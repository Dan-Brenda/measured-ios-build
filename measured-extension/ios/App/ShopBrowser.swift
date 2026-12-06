// Phase 400: the Shop tab's browser. A WebKit view with its own private
// website data, kept in memory only: no sign-ins, cookies, cache or history
// outlive the app (Dan's decision 4). Buying happens through "Open in Safari",
// which hands the same page to the store's own app or to the browser.
//
// The page is read only when she taps "Your size": the card (ShopCardView)
// asks for the extension's page scripts then, through ShopBridge, exactly as
// the extension's popup does in Safari.
//
// Phase 412 (Dan's decisions, 2026-10-09: the Shop tab is the heart of the
// app): "Your size" is now the size bar along the bottom of a page. She taps
// "Find my size" on it, the card opens out of sight (ShopCard) and reads the
// page exactly as before, and the bar shows her size, the rating's reason and
// the stock line from that card; tapping the bar shows the card itself. With
// nothing saved, the bar asks for her measurements first, and reads once she
// has saved them. Whether a listing is read without her tap is Dan's to
// decide (ShopReading.automatic, off). The tab also remembers her recent and
// favourite stores and the store she was last in (ShopPlaces).
//
// Phase 415 (Dan's decisions, 2026-10-10): the bar reads each page as it
// loads (his answer 1 at the merge of 412, ShopReading.automatic), and a page
// that is not a bra listing gets a quiet line instead ("Open any bra to see
// your size here"). Never stuck: a window a store opens (a survey, a sign-up
// offer) comes up over the page with a Done button, and its own close works
// (window.close()); a store's alerts and questions are iOS's own dialogs, not
// answered unseen; text-message links (sign-up offers) open Messages; and she
// can always pinch to zoom, as in Safari, so a pop-up taller than the screen
// can still be reached.
//
// Phase 441 (Dan, 2026-10-18, on build 90): the page shows it's loading. A
// thin rose bar fills along the bottom of the top bar while the page itself
// loads (WebKit's isLoading, which is the main frame's alone, and its
// estimatedProgress), then fades; reload is Stop meanwhile; VoiceOver hears
// "Loading" and "Loaded" once each. Copy link puts the page's address on the
// pasteboard, from the page menu (ShopView).

import Combine
import SafariServices
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

@MainActor
final class ShopModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    @Published var address = ""
    @Published private(set) var pageURL: URL?
    @Published private(set) var title = ""
    @Published private(set) var isLoading = false
    @Published private(set) var canGoBack = false
    @Published private(set) var canGoForward = false
    @Published private(set) var loadFailed = false
    /// Phase 420: the store's page stays loaded under the Shop home, so its media
    /// stops there and can't start again until she is back in a store.
    @Published var showStart = true {
        didSet { if showStart != oldValue { showStart ? stopMedia() : allowMedia() } }
    }
    @Published var showCard = false {
        didSet { if showCard { rating.cancel() } }
    }
    @Published var notice: String?
    @Published var extensionState: ExtensionState = .unknown
    /// Phase 412: the size bar along the bottom of a page.
    @Published private(set) var bar: ShopBarState = .hidden
    /// Phase 412: the measurements screen, asked for by the bar.
    @Published var showMeasurements = false
    /// Phase 415: a window the store's page opened, shown over the page.
    @Published var popup: ShopPopup?
    /// Phase 441: the loading bar's fill while the page loads (0 to 1), nil when there's no bar.
    @Published private(set) var loadProgress: Double?
    /// Phase 441: "Link copied", shown for a moment after Copy link.
    @Published private(set) var linkCopied = false
    /// Phase 452 (developer mode): a page saved for testing, for the share sheet; and the short note that one was saved.
    @Published var captureToShare: SavedCapture?
    @Published private(set) var captureNote: String?
    @Published private(set) var developerMode = DeveloperMode.isOn

    let webView: WKWebView
    let bridge: ShopBridge
    let testHooks: ShopTestHooks
    /// Phase 412: the Shop tab's one card, read out of sight and shown when she taps the bar.
    let card: ShopCard
    /// Phase 412: her recent and favourite stores, and the last one she was in.
    let places: ShopPlaces
    /// Phase 476: Apple's rating prompt, at a good moment (RatingPrompt.swift): told when the bar answers.
    let rating: RatingPrompt
    private var observations: [NSKeyValueObservation] = []
    private var measurementsObserver: NSObjectProtocol?
    private var appObservers: [NSObjectProtocol] = []
    /// Bumped whenever the bar starts over (a new page, new measurements), so a read in flight for the old one is dropped.
    private var readGeneration = 0
    /// The page the bar is for, and the page the card was last opened on (host and path).
    private var barPage: String?
    private var cardPage: String?
    /// She asked for her size with nothing saved: read the page once she saves her measurements.
    private var readAfterSaving = false
    /// Phase 441: VoiceOver has heard "Loading" for this load, and hears "Loaded" (or "Stopped") once.
    private var announcedLoading = false
    /// Bumped by each load and each Copy link, so a late fade or "Link copied" timer is dropped.
    private var loadGeneration = 0
    /// Phase 502 (RULEBOOK 497.9): when the page now loading started, for the bar's "This page is slow to load."
    private var pageLoadStarted: Date?
    /// Phase 502 (the Claude Fable review's finding 2): the main-frame address asked for and not yet committed, so "Tap to
    /// try again" on a slow page asks for it again (reload() would reload the last committed page, or nothing).
    private var pendingURL: URL?
    private var copyGeneration = 0

    override init() {
        testHooks = ShopTestHooks.fromLaunch()
        // Phase 410: the app's one store, shared with My sizes (ShopStorage.shared).
        bridge = ShopBridge(storage: .shared)
        card = ShopCard(bridge: bridge, testHooks: testHooks)
        places = .shared
        rating = .shared
        let config = WKWebViewConfiguration()
        // Private browsing: website data in memory only, never written to disk.
        config.websiteDataStore = .nonPersistent()
        config.applicationNameForUserAgent = ShopModel.safariName
        // Phase 415 (Dan's decision at the merge, 2026-10-10): a page may open a window
        // from its script (a survey's "Yes", window.open), as Victoria's Secret's does.
        // False since Phase 400, which kept WebKit from ever asking for the window, so
        // the survey's "Yes" did nothing (runs 38114828195 and 38117668736). The window
        // comes up over the page with Done (createWebViewWith), so she stays in control.
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.dataDetectorTypes = []
        // Phase 415: she can always zoom, as Safari lets her, even where a page
        // asks not to, so a pop-up taller than the screen can still be reached.
        config.ignoresViewportScaleLimits = true
        // Phase 420 (Dan's iPhone, 2026-10-11): a store's videos play inside its
        // page, as in Safari. WebKit's default on iPhone is false, which put every
        // video a store started (SKIMS', Blush's) in the full-screen player, and
        // the store's own script started it again after each swipe. A video with
        // sound waits for her tap; a muted one may start by itself, as in Safari.
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .audio
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: bridge.world, name: ShopBridge.pageHandler)
        // Phase 441: a UI test's slow page (Debug only, -shopSlowPage).
        testHooks.prepare(config)
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.accessibilityIdentifier = "shopPage"
        // Phase 476: while this page loads she is busy, and the prompt waits.
        rating.shop = self
        #if DEBUG
        webView.isInspectable = true
        #endif
        bridge.store = webView
        bridge.tabInfo = { [weak self] in
            guard let self else { return ("", "", false) }
            return (self.showStart ? "" : (self.webView.url?.absoluteString ?? ""), self.webView.title ?? "", self.webView.isLoading)
        }
        bridge.openLink = { [weak self] url in self?.openFromCard(url) }
        // Phase 418: "Show me on the page" closes the card, so she sees her size outlined.
        bridge.closeCard = { [weak self] in self?.showCard = false }
        bridge.pageChanged = { [weak self] in self?.cardStartedOver() }
        // Phase 531: the card redrew with another answer for a chart the page gained; the bar is read again from it,
        // as when the card closes.
        bridge.cardRedrawn = { [weak self] in self?.cardClosed() }
        observations = [
            webView.observe(\.canGoBack, options: [.initial, .new]) { [weak self] view, _ in Task { @MainActor in self?.canGoBack = view.canGoBack } },
            webView.observe(\.canGoForward, options: [.initial, .new]) { [weak self] view, _ in Task { @MainActor in self?.canGoForward = view.canGoForward } },
            webView.observe(\.isLoading, options: [.initial, .new]) { [weak self] view, _ in Task { @MainActor in self?.loadingChanged(view.isLoading) } },
            webView.observe(\.estimatedProgress, options: [.new]) { [weak self] view, _ in Task { @MainActor in self?.progressChanged(view.estimatedProgress) } },
            webView.observe(\.title, options: [.new]) { [weak self] view, _ in Task { @MainActor in self?.title = view.title ?? "" } },
            // A store that changes its page without loading a new one (a pushed address) is a new page for the bar.
            webView.observe(\.url, options: [.new]) { [weak self] view, _ in Task { @MainActor in self?.addressChanged(view.url) } },
        ]
        measurementsObserver = NotificationCenter.default.addObserver(forName: ShopStorage.didChange, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.measurementsChanged() }
        }
        // Phase 420: the app in the background stops the page's media; back, inside a store, it may play again.
        appObservers = [
            NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.stopMedia() }
            },
            NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in if let self, !self.showStart { self.allowMedia() } }
            },
            // Phase 452: About's developer switch.
            NotificationCenter.default.addObserver(forName: DeveloperMode.didChange, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in
                    guard let self else { return }
                    self.developerMode = DeveloperMode.isOn
                    self.card.developerModeChanged()
                }
            },
        ]
        // Phase 452: a page the card saved for testing: the share sheet when the card's button asked, else the note.
        bridge.captureSaved = { [weak self] kept, share in
            Task { @MainActor in self?.captureKept(kept, share: share) }
        }
        if testHooks.active {
            testHooks.start(self)
        } else {
            restoreLastStore()
        }
    }

    /// Phase 412: the app opens on the store she was last in, at the store's
    /// own start (its bra search, or its home page), never at a page she saw.
    func restoreLastStore() {
        if let last = places.lastStore { open(last.url) }
    }

    /// Safari's own words at the end of the user agent, so a store sends the
    /// Shop tab the page it sends Safari (the phone page on iPhone; on iPad,
    /// as Safari does, the desktop page).
    static var safariName: String {
        let parts = UIDevice.current.systemVersion.split(separator: ".")
        let version = parts.prefix(2).joined(separator: ".") + (parts.count < 2 ? ".0" : "")
        return UIDevice.current.userInterfaceIdiom == .pad
            ? "Version/\(version) Safari/605.1.15"
            : "Version/\(version) Mobile/15E148 Safari/604.1"
    }

    /// A listing she can read: a web page, not the start page.
    var canReadPage: Bool {
        guard !showStart, let url = pageURL, let scheme = url.scheme else { return false }
        // Phase 502: and, in a Debug build's UI test only, the app's own held test page (ShopSlowPages).
        return scheme == "https" || scheme == "http" || testHooks.barOnTestPage(url)
    }

    var flag: ShopFlag? { showStart ? nil : ShopFlags.shared.flag(for: pageURL) }

    // MARK: Going places

    /// The address bar: a store's address, with or without https://. Phase
    /// 412: on the Shop home it also searches the stores; a search that finds
    /// one store opens it.
    func go(_ text: String) {
        notice = nil
        if let url = ShopModel.address(from: text) {
            open(url)
            return
        }
        let found = ShopStoreList.shared.matching(text)
        if !text.trimmingCharacters(in: .whitespaces).isEmpty, found.count == 1, let store = found.first {
            open(store.url)
            return
        }
        notice = "Type a store's address, like target.com."
    }

    static func address(from text: String) -> URL? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !trimmed.contains(" ") else { return nil }
        let withScheme = trimmed.lowercased().hasPrefix("https://") || trimmed.lowercased().hasPrefix("http://") ? trimmed : "https://\(trimmed)"
        guard var parts = URLComponents(string: withScheme), let host = parts.host, host.contains("."), !host.hasPrefix("."), !host.hasSuffix(".") else { return nil }
        parts.scheme = "https"
        return parts.url
    }

    func open(_ url: URL) {
        showStart = false
        loadFailed = false
        notice = nil
        address = url.host ?? url.absoluteString
        if let store = ShopStoreList.shared.store(for: url) { places.visited(store) } else { places.openedAStore() }
        pageURL = url
        pageLoadStarted = Date()
        startBar(for: url)
        webView.load(URLRequest(url: url))
    }

    /// Phase 415: a store from Home (or anywhere): opened in the Shop tab.
    func open(_ store: ShopStore) {
        open(store.url)
    }

    func back() { webView.goBack() }
    func forward() { webView.goForward() }

    func reload() {
        loadFailed = false
        pageLoadStarted = Date()
        webView.reload()
    }

    func home() {
        showCard = false
        popup = nil
        showStart = true
        address = ""
        notice = nil
        startBar(for: nil)
        places.leftStores()
    }

    /// Phase 420 (Dan's iPhone, 2026-10-11): leaving a store ("Stores") or the
    /// app stops every video and sound on its page, and keeps them stopped: a
    /// store's script that starts a stopped video again (SKIMS', Blush's) put it
    /// back on screen over the Shop home. Suspended until she is in a store again.
    func stopMedia() {
        webView.pauseAllMediaPlayback {}
        webView.setAllMediaPlaybackSuspended(true) {}
        popup?.view.pauseAllMediaPlayback {}
    }

    /// Back in a store (or the app, inside one): its page may play again.
    func allowMedia() {
        webView.setAllMediaPlaybackSuspended(false) {}
    }

    // MARK: Phase 452: "Save page for testing" (developer mode only)

    /// The "…" menu's "Save page for testing": the page as the card read it, scrubbed on the phone
    /// (src/pageCapture.js), kept under About, "Saved for testing", then the share sheet. Nothing is sent.
    func savePageForTesting() {
        guard DeveloperMode.isOn, !showStart else { return }
        showCaptureNote("Saving this page…")
        bridge.capturePage { [weak self] answer in
            guard let self else { return }
            guard answer["ok"] as? Bool == true, let store = CaptureStore.phone() else {
                // Phase 455: and what was left on the page, by kind (build 96's note named none of it), shown longer.
                let left = (answer["left"] as? [String]) ?? []
                let leftWords = left.isEmpty ? "" : " Left on the page: \(left.joined(separator: ", "))."
                self.showCaptureNote("Not saved: \(answer["reason"] as? String ?? "no answer from the page").\(leftWords)", seconds: left.isEmpty ? 3 : 8)
                return
            }
            // Kept as the card's own captures are: through the same messages, in parts.
            let id = String(UUID().uuidString.filter { $0.isLetter || $0.isNumber }.prefix(20))
            let summary = answer["summary"] as? [String: Any] ?? [:]
            let data = answer["data"] as? String ?? ""
            let begin: [String: Any] = ["type": "measuredCapture", "op": "begin", "id": id, "name": answer["name"] as? String ?? "measured-capture.json.gz",
                                        "encoding": answer["encoding"] as? String ?? "json", "host": summary["host"] as? String ?? "",
                                        "title": summary["title"] as? String ?? "", "road": "shop-tab", "trigger": ["kind": "button"],
                                        "address": self.webPageURL?.absoluteString ?? "", "share": true]
            var ok = CaptureMessages.answer(begin, store: store)["ok"] as? Bool == true
            if ok { ok = CaptureMessages.answer(["type": "measuredCapture", "op": "part", "id": id, "index": 0, "data": data], store: store)["ok"] as? Bool == true }
            if ok {
                _ = CaptureMessages.answer(["type": "measuredCapture", "op": "end", "id": id, "parts": 1], store: store) { [weak self] kept, share in
                    self?.captureKept(kept, share: share)
                }
            } else {
                self.showCaptureNote("Not saved: the file couldn't be written.")
            }
        }
    }

    private func captureKept(_ kept: SavedCapture, share: Bool) {
        if share { captureToShare = kept } else { showCaptureNote("Saved for testing") }
    }

    private func showCaptureNote(_ text: String, seconds: Double = 3) {
        captureNote = text
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in
            if self?.captureNote == text { self?.captureNote = nil }
        }
    }

    /// "Open in Safari": the same page outside the app. A normal open, so iOS
    /// gives it to the store's own app when she has it, and otherwise to her
    /// browser (Safari, unless she chose another).
    func openOutside() {
        guard let url = pageURL ?? webView.url, url.scheme == "https" || url.scheme == "http" else { return }
        UIApplication.shared.open(url)
    }

    // MARK: The page title, its menu and the loading bar (Phase 441)

    /// The page's address when it is a web page (what Share… and Open in Safari take).
    var webPageURL: URL? {
        guard let url = pageURL ?? webView.url, url.scheme == "https" || url.scheme == "http" else { return nil }
        return url
    }

    /// The page title: the store's domain, without "www.", as Safari shows it.
    var displayHost: String {
        let host = pageURL?.host ?? address
        return host.lowercased().hasPrefix("www.") ? String(host.dropFirst(4)) : host
    }

    /// Copy link: the page's full address on the pasteboard, as a link and as text.
    func copyLink() {
        guard let url = pageURL ?? webView.url else { return }
        UIPasteboard.general.setItems([[UTType.url.identifier: url, UTType.utf8PlainText.identifier: url.absoluteString]])
        testHooks.copied()
        announce("Link copied")
        copyGeneration += 1
        let generation = copyGeneration
        linkCopied = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
            guard let self, generation == self.copyGeneration else { return }
            self.linkCopied = false
        }
    }

    /// Stop: the page stops loading where it is.
    func stop() {
        webView.stopLoading()
        if announcedLoading {
            announcedLoading = false
            announce("Stopped")
        }
    }

    /// WebKit's isLoading, the page itself (the main frame): a store's own
    /// requests once its page is up never change it, so the bar never flickers
    /// for them. The bar starts small the moment a load starts, and on the end
    /// (finished, failed or stopped) fills and fades.
    private func loadingChanged(_ loading: Bool) {
        guard loading != isLoading else { return }
        isLoading = loading
        loadGeneration += 1
        if loading {
            pageLoadStarted = Date()
            loadProgress = 0.08
            if !showStart && !announcedLoading {
                announcedLoading = true
                announce("Loading")
            }
            return
        }
        guard loadProgress != nil else { return }
        loadProgress = 1
        let generation = loadGeneration
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self, generation == self.loadGeneration, !self.isLoading else { return }
            self.loadProgress = nil
        }
    }

    /// The fill follows WebKit's estimate, only forward, and only while the page loads
    /// (a finished page's 1.0, read as the next load starts, is not taken).
    private func progressChanged(_ progress: Double) {
        guard isLoading, let shown = loadProgress, progress < 1 else { return }
        loadProgress = max(shown, progress)
    }

    /// One VoiceOver announcement (and, in a UI test, a note of it).
    private func announce(_ text: String) {
        UIAccessibility.post(notification: .announcement, argument: text)
        testHooks.announced(text)
    }

    // MARK: The size bar (Phase 412)

    /// Whether a page is read without her tap: Dan's question 1 (ShopReading,
    /// yes since Phase 415), or a UI test of that answer (Debug only). A UI test
    /// may hold the bar at "Find my size" (-shopHoldRead) to see it before a read.
    var readsAutomatically: Bool { (ShopReading.automatic && !testHooks.holdRead) || testHooks.autoRead }

    /// A page's identity for the bar: its host and path. A store adding words
    /// to the address of the same page (a colour chosen, a tracking tag) is
    /// the same listing, and the same card (one bra, one card, Phase 389).
    static func pageKey(_ url: URL?) -> String? {
        guard let url, let host = url.host else { return nil }
        return host.lowercased() + url.path
    }

    /// The bar starts over for a page: nothing read yet.
    private func startBar(for url: URL?) {
        rating.cancel()
        readGeneration += 1
        barPage = ShopModel.pageKey(url)
        guard !showStart, let url, let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http" || testHooks.barOnTestPage(url) else {
            bar = .hidden
            return
        }
        bar = bridge.storage.hasMeasurements ? .ready : .measurements
    }

    /// The store changed the page's address without loading a new page.
    private func addressChanged(_ url: URL?) {
        guard !showStart, let url, ShopModel.pageKey(url) != barPage else { return }
        guard url.scheme == "https" || url.scheme == "http" else { return }
        pageURL = url
        address = url.host ?? url.absoluteString
        startBar(for: url)
        if readsAutomatically && bar == .ready {
            let generation = readGeneration
            // Give the page a moment to draw what the new address shows.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
                guard let self, generation == self.readGeneration, self.bar == .ready, !self.webView.isLoading else { return }
                self.readPage()
            }
        }
    }

    /// The bar was tapped.
    func barTapped() {
        switch bar {
        case .hidden, .reading, .waiting:
            break
        case .slow:
            // Phase 502: "This page is slow to load. Tap to try again.": the page again, and the read once it has loaded.
            // The review's finding 2: a page asked for and never committed is asked for again, not the one before it.
            if let pending = pendingURL {
                loadFailed = false
                pageLoadStarted = Date()
                webView.load(URLRequest(url: pending))
            } else {
                reload()
            }
            readPage()
        case .measurements:
            askForMeasurements()
        case .ready, .failed, .elsewhere:
            readPage()
        case .answer, .note, .ask:
            // The 1.1.0 audit (Phase 520, F6.1): the ask opens the card too, where "Add your hips to size this" is.
            showCard = true
        }
    }

    /// "Add your measurements to see your size": the short measurements
    /// screen, and the page read once they are saved.
    func askForMeasurements() {
        readAfterSaving = true
        showMeasurements = true
    }

    /// The measurements screen closed, saved or not.
    func measurementsClosed() {
        readAfterSaving = false
    }

    /// Reads the page she is on: the card opens out of sight, as tapping the
    /// extension opens it, and the bar is read from it once it has settled.
    func readPage() {
        guard canReadPage else { return }
        rating.cancel()
        guard bridge.storage.hasMeasurements else {
            bar = .measurements
            return
        }
        readGeneration += 1
        let generation = readGeneration
        let loadsBefore = card.loads
        bar = .reading
        cardPage = barPage
        card.open()
        Task { await self.watchCard(generation, loadsBefore: loadsBefore) }
    }

    /// The card read until it has settled: an answer unchanged for three reads
    /// in a row, as the retailer benchmark waits for the extension's
    /// (harness.waitForCard()), for 30 seconds at most.
    ///
    /// Phase 502 (Dan's round 3, approved in MERGE_497.md; RULEBOOK 497.9): the 30 seconds don't run while WebKit says
    /// the page is still loading (Mac runs 4 and 5: on the iPad's first load they ran out while the page loaded, and the
    /// bar said "Your size couldn't be read here."). Meanwhile the bar says "Finding your size / Waiting for the page to
    /// finish loading."; still loading 90 seconds after the load began, "This page is slow to load. / Tap to try again.",
    /// which reloads it. "Your size couldn't be read here." stays for a page that loaded and still couldn't be read.
    /// When each of those happens is ShopReadClock's (Rating/ShopReadClock.swift, its cases checked with and without a
    /// Mac); after the Claude Fable review of this timing, a page that keeps loading again ends the read too.
    private func watchCard(_ generation: Int, loadsBefore: Int) async {
        var clock = ShopReadClock(start: Date().timeIntervalSinceReferenceDate)
        var last: String?
        var same = 0
        var latest: ShopBarReading?
        reading: while true {
            try? await Task.sleep(nanoseconds: 150_000_000)
            guard generation == readGeneration else { return }
            switch clock.step(now: Date().timeIntervalSinceReferenceDate, loading: webView.isLoading, loadStarted: pageLoadStarted?.timeIntervalSinceReferenceDate) {
            case .wait:
                if bar != .waiting { bar = .waiting }
                same = 0
                last = nil
                latest = nil
                continue reading
            case .slow:
                bar = .slow
                return
            case .giveUp:
                apply(latest)
                // Phase 502 (Dan, ANSWERS_502_RUN4.md): "Your size couldn't be read here." is not the last word. The card
                // is still read (the clock's late steps), and a reading it settles on replaces the failure line, as if
                // it had come in time; "Tap to try again" still reads afresh. Any other line ends the watch here.
                guard bar == .failed else { return }
                same = 0
                last = nil
                latest = nil
                continue reading
            case .late:
                // Only the failure line is replaced; a tap, another page or a new read has a generation of its own.
                guard bar == .failed else { return }
            case .stop:
                return
            case .read:
                if bar == .waiting { bar = .reading }
            }
            // The card opened afresh: what it showed before is the last page's.
            guard card.loads > loadsBefore, let read = await card.readBar() else { continue }
            guard generation == readGeneration else { return }
            if read.bar.state == "waiting" {
                same = 0
                last = nil
                continue
            }
            same = read.key == last ? same + 1 : 0
            last = read.key
            latest = read.bar
            if same >= 2 {
                // Settled. What apply() shows as "couldn't be read" (any state but these three).
                // The 1.1.0 audit (Phase 520, F6.1): the ask is settled too, never a failure to read again.
                let failure = !["answer", "note", "measurements", "ask"].contains(latest?.state ?? "")
                if clock.gaveUpAt != nil {
                    // Late, it replaces only the failure line, if that is still what the bar says (run 4's Part 2), and
                    // only with something else: the failure line is shown once, not again every few reads (its re-check).
                    if bar != .failed { return }
                    if failure {
                        same = 0
                        last = nil
                        latest = nil
                        continue reading
                    }
                }
                apply(latest)
                // Dan (ANSWERS_502_RUN4.md): a card settled on "couldn't be read", in the 30 seconds or after, is watched
                // on, so a later answer still replaces that line (the clock's late steps, from now if it had not given up).
                guard bar == .failed else { return }
                if clock.gaveUpAt == nil { _ = clock.gaveUp(now: Date().timeIntervalSinceReferenceDate) }
                same = 0
                last = nil
                latest = nil
                continue reading
            }
        }
    }

    private func apply(_ read: ShopBarReading?) {
        testHooks.barRead()
        guard let read else {
            bar = .failed
            return
        }
        switch read.state {
        case "answer":
            bar = .answer(read)
            // Phase 476: a size on this listing; the prompt counts it and, at a good moment, asks.
            rating.shown(listing: barPage, badge: read.badge ?? "", sizeShown: !(read.size ?? "").isEmpty, soldOut: read.struck ?? false, suggested: read.suggested ?? false)
        case "note":
            // Read without her tap, a page that is not a listing gets a quiet
            // line (Phase 415; no bar before); when she asked, the bar says what
            // the card says.
            bar = readsAutomatically ? .elsewhere : .note(read.note ?? "")
        case "measurements":
            bar = .measurements
        case "ask":
            // The 1.1.0 audit (Phase 520, F6.1 / F4.4 / F11.1): a swim or underwear card asking for her hips (or waist and
            // hips): Home's ask, and a tap opens the card. It read as a card still drawing, then "couldn't be read".
            bar = .ask(read)
        default:
            bar = .failed
        }
    }

    /// The card's sheet or popover closed. She may have chosen another size,
    /// or changed or deleted her measurements, on the card: the bar is read
    /// again from it, if it is still this page's card.
    func cardClosed() {
        guard let page = barPage, page == cardPage else { return }
        switch bar {
        case .answer, .note, .ask, .failed, .elsewhere:
            break
        default:
            return
        }
        let generation = readGeneration
        Task {
            guard let read = await card.readBar(), generation == readGeneration, read.bar.state != "waiting" else { return }
            apply(read.bar)
        }
    }

    /// Phase 444 (Dan's brief, 2026-10-18): the page changed under the card (a colour chosen in
    /// place, or the store's own stock answer arriving after the card read the page), and the card
    /// took its answer down and is reading the page again (popup.js pageChangedUnderCard()). The bar,
    /// read from the card, waits and is read again, so it never keeps stock from a colour or size no
    /// longer on screen.
    private func cardStartedOver() {
        guard let page = barPage, page == cardPage else { return }
        switch bar {
        case .answer, .note, .ask, .failed, .elsewhere:
            break
        default:
            return
        }
        rating.cancel()
        readGeneration += 1
        let generation = readGeneration
        bar = .reading
        // The card did not load again: what it shows from now on is this read's.
        Task { await self.watchCard(generation, loadsBefore: card.loads - 1) }
    }

    /// Her measurements were saved or deleted, here or in My sizes.
    private func measurementsChanged() {
        // The card on screen answers for itself; the bar is read again when it closes.
        if showCard { return }
        if readAfterSaving, bridge.storage.hasMeasurements {
            readAfterSaving = false
            showMeasurements = false
            readPage()
            return
        }
        guard !showStart, bar != .hidden, bar != .reading else { return }
        startBar(for: pageURL)
        if readsAutomatically && bar == .ready { readPage() }
    }

    /// A link on the card: another store's listing opens here; an email opens Mail.
    private func openFromCard(_ url: URL) {
        switch url.scheme {
        case "https", "http":
            showCard = false
            open(url)
        case "mailto", "sms", "tel":
            UIApplication.shared.open(url)
        default:
            break
        }
    }

    // MARK: Whether the Safari extension is on

    /// iOS 26.2 and later tell an app whether its own Safari extension is on.
    /// Earlier, the Shop tab cannot tell, and says so by offering both ways.
    func refreshExtensionState() {
        if let forced = testHooks.extensionState {
            extensionState = forced
            return
        }
        if #available(iOS 26.2, *) {
            SFSafariExtensionManager.getStateOfExtension(withIdentifier: ShopFlags.extensionID) { [weak self] state, _ in
                Task { @MainActor in
                    guard let self else { return }
                    if let state { self.extensionState = state.isEnabled ? .on : .off } else { self.extensionState = .unknown }
                }
            }
        }
    }

    /// Safari's extension settings, where iOS lets an app open them (26.2 and later).
    var canOpenSafariSettings: Bool {
        if #available(iOS 26.2, *) { return true }
        return false
    }

    func openSafariSettings() {
        if #available(iOS 26.2, *) {
            SFSafariSettings.openExtensionsSettings(forIdentifiers: [ShopFlags.extensionID]) { _ in }
        }
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
        // Phase 441: a UI test's slow page (Debug only; never in a Release build).
        if testHooks.servesTestPage(url) { return decisionHandler(.allow) }
        switch scheme {
        case "https", "http":
            if action.targetFrame?.isMainFrame ?? true {
                bridge.prepareUserScripts(for: url.host ?? "", in: webView.configuration.userContentController)
                pendingURL = url
            }
            decisionHandler(.allow)
        case "about", "blob", "data":
            decisionHandler(.allow)
        case "mailto", "tel", "sms":
            // Phase 415: "sms" too, a sign-up offer's "Text me" (Victoria's Secret's).
            if action.navigationType == .linkActivated { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        default:
            // Another app's address: not opened from inside a page. "Open in
            // Safari" is how she leaves the app.
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping @MainActor @Sendable (WKNavigationResponsePolicy) -> Void) {
        // No downloads: only what the browser can show.
        decisionHandler(response.canShowMIMEType ? .allow : .cancel)
    }

    /// Phase 502 (the review's finding 4): every main-frame navigation's load is timed from its own start, so a link
    /// tapped while another page was still loading (isLoading never false between them) is not "slow" 10 seconds in.
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        pageLoadStarted = Date()
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        pageURL = webView.url
        if let url = webView.url { address = url.host ?? url.absoluteString }
        loadFailed = false
        pendingURL = nil
        bridge.storeNavigated()
        if !showStart {
            if let store = ShopStoreList.shared.store(for: webView.url) { places.visited(store) }
            // A new page starts the bar over; the page she opened, arriving, keeps
            // a read she has already asked for.
            if ShopModel.pageKey(webView.url) != barPage { startBar(for: webView.url) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageURL = webView.url
        title = webView.title ?? ""
        if announcedLoading {
            announcedLoading = false
            announce("Loaded")
        }
        testHooks.pageFinished(webView)
        // Phase 502 (the review's finding 1): a page that finishes after the bar said "This page is slow to load." is
        // read now, the read she asked for or the automatic one, rather than left saying slow on a loaded page.
        if !showStart && (bar == .slow || (readsAutomatically && bar == .ready)) { readPage() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        // A load cancelled by a newer one (a link tapped while it was pending) leaves the newer one's address.
        if (error as NSError).code != NSURLErrorCancelled {
            pendingURL = nil
            loadFailed = true
            // The page's own "This page didn't load" says the rest.
            announcedLoading = false
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { announcedLoading = false }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: WKUIDelegate

    /// A link that asks for a new window. Phase 415: a window the page opens
    /// itself (a survey, a sign-up offer: window.open, which the page may
    /// then write into and close) comes up over the page in a sheet with a
    /// Done button, as Safari gives it a tab of its own, so the store's page
    /// stays as it was underneath. Phase 400 loaded it in place of the page,
    /// where its own close did nothing and the store's page was gone. A plain
    /// link to a new tab (a size guide's "open in new tab") still opens here,
    /// in the same page.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        let url = action.request.url
        let scheme = url?.scheme?.lowercased() ?? ""
        testHooks.note("asked:\(scheme.isEmpty ? "empty" : scheme)")
        guard webView === self.webView, action.targetFrame == nil else {
            testHooks.note("refused:not-the-page")
            return nil
        }
        if action.navigationType == .linkActivated, let url, scheme == "https" || scheme == "http" {
            webView.load(URLRequest(url: url))
            testHooks.note("link:same-page")
            return nil
        }
        // A window with no address yet (window.open('') or about:blank) is accepted: the
        // page then writes into it or sends it an address, and the window loads whatever
        // comes (ShopPopupHandler allows web pages, about:, blob: and data:).
        guard scheme.isEmpty || ["https", "http", "about", "blob", "data"].contains(scheme) else {
            testHooks.note("refused:\(scheme)")
            return nil
        }
        if popup != nil { closePopup() }
        let child = WKWebView(frame: .zero, configuration: configuration)
        let handler = ShopPopupHandler(open: { [weak self] link in self?.openFromPopup(link) },
                                       closed: { [weak self] in self?.closePopup() })
        child.navigationDelegate = handler
        child.uiDelegate = handler
        child.accessibilityIdentifier = "shopPopupPage"
        let host = url?.host ?? self.webView.url?.host ?? ""
        popup = ShopPopup(view: child, handler: handler, host: host)
        testHooks.note("made")
        return child
    }

    /// The window a page opened, gone: closed by its own page, Done, or the stores.
    func closePopup() {
        guard let open = popup else { return }
        popup = nil
        open.view.stopLoading()
        testHooks.note("closed")
    }

    /// The window's sheet is on screen (a UI test reads it, ShopTestHooks).
    func popupShown() {
        testHooks.note("shown")
    }

    /// A link in the pop-up window that leaves it: the store's own pages open in the Shop tab.
    private func openFromPopup(_ url: URL) {
        closePopup()
        open(url)
    }

    // Phase 415: a store's alerts, confirmations and questions, as iOS's own
    // dialogs over the app, as Safari shows them, never answered unseen.

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable () -> Void) {
        let alert = UIAlertController(title: frame.securityOrigin.host, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        if !ShopDialogs.present(alert) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (Bool) -> Void) {
        let alert = UIAlertController(title: frame.securityOrigin.host, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        if !ShopDialogs.present(alert) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (String?) -> Void) {
        let alert = UIAlertController(title: frame.securityOrigin.host, message: prompt, preferredStyle: .alert)
        alert.addTextField { field in field.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { [weak alert] _ in completionHandler(alert?.textFields?.first?.text ?? "") })
        if !ShopDialogs.present(alert) { completionHandler(nil) }
    }
}

/// Phase 415: a window the store's page opened, and what drives it.
struct ShopPopup: Identifiable {
    let id = UUID()
    let view: WKWebView
    let handler: ShopPopupHandler
    let host: String
}

/// The pop-up window's own delegate: what it may load, a link out of it, and its close.
@MainActor
final class ShopPopupHandler: NSObject, WKNavigationDelegate, WKUIDelegate {
    private let open: (URL) -> Void
    private let closed: () -> Void

    init(open: @escaping (URL) -> Void, closed: @escaping () -> Void) {
        self.open = open
        self.closed = closed
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
        switch scheme {
        case "https", "http", "about", "blob", "data":
            decisionHandler(.allow)
        case "mailto", "tel", "sms":
            if action.navigationType == .linkActivated { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        default:
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping @MainActor @Sendable (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .cancel)
    }

    /// The page closed its own window (window.close()).
    func webViewDidClose(_ webView: WKWebView) {
        closed()
    }

    /// A link from the pop-up that wants a window of its own opens in the Shop tab.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["https", "http"].contains(url.scheme ?? "") { open(url) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable () -> Void) {
        let alert = UIAlertController(title: frame.securityOrigin.host, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        if !ShopDialogs.present(alert) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (Bool) -> Void) {
        let alert = UIAlertController(title: frame.securityOrigin.host, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        if !ShopDialogs.present(alert) { completionHandler(false) }
    }
}

/// Phase 415: shows a store's dialog over whatever is on screen (the page, the
/// card's sheet or a pop-up's), or says it could not.
@MainActor
enum ShopDialogs {
    static func present(_ alert: UIAlertController) -> Bool {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let window = scenes.flatMap { $0.windows }.first { $0.isKeyWindow } ?? scenes.first?.windows.first
        guard var top = window?.rootViewController else { return false }
        while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
        guard !(top is UIAlertController) else { return false }
        top.present(alert, animated: true)
        return true
    }
}

enum ExtensionState: String {
    case unknown, on, off
}

/// Phase 412: whether the Shop tab reads a listing without her tap.
///
/// Dan's question 1 (PHASE412_APP_SHOP_FIRST_FINDINGS.md), answered yes at
/// the merge of 412 and built in Phase 415 (his decision 10, 2026-10-10): the
/// bar reads each page once it has loaded, on the phone, and nothing it reads
/// leaves it. The privacy policy's Shop tab sentences say so.
enum ShopReading {
    static let automatic = true
}

/// The store page itself.
struct ShopPageView: UIViewRepresentable {
    let model: ShopModel

    func makeUIView(context: Context) -> WKWebView { model.webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
