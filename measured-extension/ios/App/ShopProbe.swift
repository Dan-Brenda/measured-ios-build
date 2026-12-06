// Phase 400: what the UI tests and the flag list's survey drive in the Shop
// tab. Debug builds only: in a Release build (TestFlight, the App Store) every
// hook is off and nothing here runs.
//
// Launch arguments (Debug):
//   -shopFixture <id>    load a saved store page (ShopTest/fixtures/<id>.html at
//                        its own address, every network load blocked)
//   -shopBody <u/b>      her measurements, in memory only (e.g. 30/35); Phase 520:
//                        or <u/b/w/h> with her waist and hips (e.g. 32/38/29/40.5)
//   -shopFlagged         show the banner on any store
//   -shopExtensionState on|off|unknown
//   -shopSurvey <json>   the flag list's survey: {listings:[{id,url}], bodies:
//                        [{id,underbust,bust}]}; prints one line per listing
//                        ("MEASURED_SURVEY {...}") and exits when done
//   -shopAutoRead        Phase 412: the size bar reads each page without a tap,
//                        as it would if Dan says yes (ShopReading.automatic)
//   -shopOffline         Phase 412: every network load blocked, store pages
//                        included, so a test can open a store from the Shop
//                        home without reaching a live store
//   -shopPlaces <json>   Phase 412: the stores remembered at launch, in memory
//                        only (ShopPlaces.Saved: recent, favourites, last)
//   -shopHoldRead        Phase 415: the bar waits for her tap ("Find my size"),
//                        as before Dan's answer, to see it before a read
//   -shopPopup           Phase 415: the saved page puts up a store's pop-up once
//                        it has loaded (a survey over a dark shade, its close,
//                        "No thanks", and "Yes", which opens a window of its own
//                        that its "Close survey" button closes), as Victoria's
//                        Secret's did when Caitlin got stuck
//   -shopChangeInPlace   Phase 444: once the bar has read the saved page, the page
//                        changes in place (its address, as a colour chosen in place
//                        changes Target's), so a test sees the bar read again
//   -shopSlowPage        Phase 441: opens a test page served by the app itself
//                        (measured-test://store/page-1), sent a little at a
//                        time over a few seconds, with a link to a second one,
//                        so the loading bar and Stop can be seen; no network
//   -shopHeldPage        Phase 502: the same server's held page
//                        (measured-test://store/held): its first lines at once,
//                        then a line every 5 seconds for 150 seconds, so the
//                        page is still loading at 90 and the size bar's slow
//                        first load can be seen (RULEBOOK 497.9); no network
//
// Phase 441 also keeps, for the UI tests, each VoiceOver announcement the
// browser made ("shopLoadProbe") and what the pasteboard holds after Copy link
// ("shopPasteboardProbe"), read back by the app, which copied it.
//
// The card is read with the retailer benchmark's own reader (readCardInPage in
// benchmark/lib/harness.js, staged as ShopTest/card-reader.js), so the app's
// card and the extension's are compared field by field, the same way.

import SwiftUI
import WebKit

@MainActor
final class ShopTestHooks: ObservableObject {
    let active: Bool
    let extensionState: ExtensionState?
    /// Phase 412: the bar reads without a tap (a UI test of Dan's question 1).
    let autoRead: Bool
    /// Phase 415: the bar waits for her tap.
    let holdRead: Bool
    @Published private(set) var probe = "closed"
    /// Phase 415: what happened to a window a store's page asked for, in order
    /// ("asked:about made shown closed"), for the pop-up test (Debug only).
    @Published private(set) var windowNotes = ""
    /// Phase 441: the browser's VoiceOver announcements, in order ("Loading Loaded").
    @Published private(set) var loadNotes = ""
    /// Phase 441: the pasteboard after Copy link ("copied:" and the text), or "none".
    @Published private(set) var pasteboard = "none"
    /// Phase 444: how many times the bar has taken a reading of the card.
    @Published private(set) var barReads = 0

    /// Phase 441: the slow test page's address scheme (Debug only).
    static let testScheme = "measured-test"
    /// Phase 502: open the held page rather than the slow one (-shopHeldPage).
    static var heldPage: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-shopHeldPage")
        #else
        return false
        #endif
    }

    #if DEBUG
    private let fixture: String?
    private let slowPage: Bool
    private var slowPages: ShopSlowPages?
    /// Underbust and bust, and (Phase 520) waist and hips where given.
    private let body: [Double]?
    private let flagged: Bool
    private let survey: [String: Any]?
    private let offline: Bool
    private let popup: Bool
    private var popupShown = false
    private let changeInPlace: Bool
    private weak var model: ShopModel?
    private weak var card: WKWebView?
    private var poll: Timer?
    private var lastKey: String?
    private var sameReads = 0
    private(set) var generation = 0
    private(set) var latest: [String: Any]?
    private(set) var settled = false
    private let reader: String = (try? String(contentsOf: (Bundle.main.resourceURL ?? Bundle.main.bundleURL).appendingPathComponent("ShopTest/card-reader.js"), encoding: .utf8)) ?? ""
    #endif

    private init(active: Bool, extensionState: ExtensionState?) {
        self.active = active
        self.extensionState = extensionState
        autoRead = false
        holdRead = false
        #if DEBUG
        fixture = nil; body = nil; flagged = false; survey = nil; offline = false; popup = false; slowPage = false; changeInPlace = false
        #endif
    }

    #if DEBUG
    private init(fixture: String?, body: [Double]?, flagged: Bool, extensionState: ExtensionState?, survey: [String: Any]?, autoRead: Bool, offline: Bool,
                 holdRead: Bool, popup: Bool, slowPage: Bool, changeInPlace: Bool) {
        self.slowPage = slowPage
        self.changeInPlace = changeInPlace
        self.fixture = fixture
        self.body = body
        self.flagged = flagged
        self.survey = survey
        self.extensionState = extensionState
        self.autoRead = autoRead
        self.offline = offline
        self.holdRead = holdRead
        self.popup = popup
        active = fixture != nil || body != nil || flagged || extensionState != nil || survey != nil || autoRead || offline || holdRead || popup || slowPage || changeInPlace
    }
    #endif

    /// Phase 419: no hooks, for the UI tests' stand-in for Safari's own extension (SharingProbe.swift).
    static func none() -> ShopTestHooks { ShopTestHooks(active: false, extensionState: nil) }

    static func fromLaunch() -> ShopTestHooks {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        func value(_ name: String) -> String? {
            guard let at = args.firstIndex(of: name), at + 1 < args.count else { return nil }
            return args[at + 1]
        }
        let body = value("-shopBody").flatMap { text -> [Double]? in
            let parts = text.split(separator: "/").compactMap { Double($0) }
            return parts.count == 2 || parts.count == 4 ? parts : nil
        }
        let survey = value("-shopSurvey").flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) as? [String: Any] }
        return ShopTestHooks(fixture: value("-shopFixture"), body: body, flagged: args.contains("-shopFlagged"),
                             extensionState: value("-shopExtensionState").flatMap(ExtensionState.init(rawValue:)), survey: survey,
                             autoRead: args.contains("-shopAutoRead"), offline: args.contains("-shopOffline"),
                             holdRead: args.contains("-shopHoldRead"), popup: args.contains("-shopPopup"), slowPage: args.contains("-shopSlowPage") || args.contains("-shopHeldPage"),
                             changeInPlace: args.contains("-shopChangeInPlace"))
        #else
        return ShopTestHooks(active: false, extensionState: nil)
        #endif
    }

    /// A small text the UI tests read: "closed", "waiting", or "settled:" and the card as JSON.
    var probeView: AnyView {
        #if DEBUG
        guard active else { return AnyView(EmptyView()) }
        return AnyView(ShopProbeLabel(hooks: self))
        #else
        return AnyView(EmptyView())
        #endif
    }

    func start(_ model: ShopModel) {
        #if DEBUG
        guard active else { return }
        self.model = model
        if let body { setBody(body[0], body[1], waist: body.count == 4 ? body[2] : nil, hips: body.count == 4 ? body[3] : nil) }
        if flagged { ShopFlags.shared.forceAll = true }
        if let fixture { loadFixture(fixture) }
        if let survey { Task { await runSurvey(survey) } }
        if slowPage && fixture == nil && survey == nil, let page = URL(string: "\(Self.testScheme)://store/\(Self.heldPage ? "held" : "page-1")") {
            model.open(page)
        } else if fixture == nil && survey == nil {
            if offline { goOffline { model.restoreLastStore() } } else { model.restoreLastStore() }
        }
        #endif
    }

    /// Phase 441: the slow test page's server, given to the browser before it is made (-shopSlowPage).
    func prepare(_ config: WKWebViewConfiguration) {
        #if DEBUG
        guard slowPage else { return }
        let pages = ShopSlowPages()
        slowPages = pages
        config.setURLSchemeHandler(pages, forURLScheme: Self.testScheme)
        #endif
    }

    /// Phase 441: an address of the slow test page, which the browser may load (Debug, -shopSlowPage only).
    func servesTestPage(_ url: URL) -> Bool {
        #if DEBUG
        return slowPage && url.scheme?.lowercased() == Self.testScheme
        #else
        return false
        #endif
    }

    /// Phase 502: the size bar on the app's own held test page (-shopHeldPage only), so a UI test sees its slow first
    /// load; the slow page of Phase 441 keeps no bar, as before.
    func barOnTestPage(_ url: URL) -> Bool {
        #if DEBUG
        return Self.heldPage && servesTestPage(url)
        #else
        return false
        #endif
    }

    /// Phase 441: a VoiceOver announcement the browser made.
    func announced(_ text: String) {
        #if DEBUG
        guard active else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.loadNotes = self.loadNotes.isEmpty ? text : "\(self.loadNotes) \(text)"
        }
        #endif
    }

    /// Phase 441: Copy link was chosen; what the pasteboard now holds, read back by the app that copied it.
    func copied() {
        #if DEBUG
        guard active else { return }
        let text = UIPasteboard.general.string ?? "nothing"
        DispatchQueue.main.async { [weak self] in self?.pasteboard = "copied:\(text)" }
        #endif
    }

    /// Phase 415: the store page finished loading: the saved page's pop-up goes up (-shopPopup), once.
    func pageFinished(_ page: WKWebView) {
        #if DEBUG
        guard popup, !popupShown else { return }
        popupShown = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            page.evaluateJavaScript(ShopTestHooks.popupScript) { _, _ in }
        }
        #endif
    }

    /// Phase 444: the bar took a reading of the card. With -shopChangeInPlace, two seconds
    /// after the first the saved page changes in place, once.
    func barRead() {
        #if DEBUG
        guard active else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.barReads += 1
            guard self.changeInPlace, self.barReads == 1, let page = self.model?.webView else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
                page.evaluateJavaScript(ShopTestHooks.changeInPlaceScript) { _, _ in }
            }
        }
        #endif
    }

    func cardOpened(_ view: WKWebView) {
        #if DEBUG
        guard active else { return }
        card = view
        // Published after this view update, never during one (SwiftUI forbids it while it makes or tears down the card).
        DispatchQueue.main.async { [weak self] in self?.probe = "waiting" }
        poll?.invalidate()
        poll = Timer.scheduledTimer(withTimeInterval: 0.15, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.readCard() }
        }
        #endif
    }

    func cardLoaded() {
        #if DEBUG
        generation += 1
        lastKey = nil
        sameReads = 0
        settled = false
        #endif
    }

    /// Phase 415: one step in a store window's life (ShopModel.createWebViewWith and after).
    func note(_ step: String) {
        #if DEBUG
        guard active else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.windowNotes = self.windowNotes.isEmpty ? step : "\(self.windowNotes) \(step)"
        }
        #endif
    }

    func cardClosed() {
        #if DEBUG
        poll?.invalidate()
        poll = nil
        card = nil
        // Published after this view update, never during one (SwiftUI forbids it while it makes or tears down the card).
        DispatchQueue.main.async { [weak self] in self?.probe = "closed" }
        #endif
    }

    #if DEBUG
    /// Phase 415: a store's survey pop-up, as stores put them up: a dark shade
    /// over the page, its close, "No thanks", and "Yes", which opens a window of
    /// its own (window.open, written into by the page) that closes itself.
    static let popupScript = #"""
    (function () {
      if (document.getElementById('msPopupTest')) return;
      var shade = document.createElement('div');
      shade.id = 'msPopupTest';
      shade.setAttribute('style', 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.55);z-index:2147483646;display:flex;align-items:center;justify-content:center;font:16px -apple-system,Helvetica,sans-serif');
      shade.innerHTML = '<div role="dialog" aria-label="Store survey" style="background:#fff;color:#222;border-radius:14px;width:86%;max-width:360px;padding:22px 20px;position:relative;box-shadow:0 8px 30px rgba(0,0,0,.3)">'
        + '<button id="msPopupClose" aria-label="Close survey" style="position:absolute;top:6px;right:8px;font-size:26px;background:none;border:0;padding:6px 10px;color:#222">&times;</button>'
        + '<h2 style="margin:0 0 8px;font-size:21px">We&rsquo;d love your feedback</h2>'
        + '<p style="margin:0 0 18px;line-height:1.4">Would you answer a few questions about your visit today?</p>'
        + '<button id="msPopupYes" style="display:block;width:100%;padding:13px;border:0;border-radius:24px;background:#c2185b;color:#fff;font-size:17px;margin-bottom:10px">Yes, take the survey</button>'
        + '<button id="msPopupNo" style="display:block;width:100%;padding:13px;border:1px solid #999;border-radius:24px;background:#fff;color:#222;font-size:17px">No thanks</button></div>';
      document.body.appendChild(shade);
      document.documentElement.style.overflow = 'hidden';
      function close() { shade.remove(); document.documentElement.style.overflow = ''; }
      document.getElementById('msPopupClose').onclick = close;
      document.getElementById('msPopupNo').onclick = close;
      document.getElementById('msPopupYes').onclick = function () {
        var w = window.open('', 'survey');
        if (w) {
          w.document.write('<!doctype html><meta name="viewport" content="width=device-width"><title>Survey</title><body style="font:17px -apple-system,Helvetica,sans-serif;padding:24px"><h1 style="font-size:24px">Your visit</h1><p>How easy was it to find what you wanted today?</p><p><button onclick="window.close()" style="padding:12px 18px;font-size:17px">Close survey</button></p></body>');
          w.document.close();
        }
        close();
      };
    })();
    """#

    /// Phase 444: the page's address changes without a load, as Target's does when a colour is
    /// chosen (?preselect=<item>); the bar's own page (host and path) stays the same.
    static let changeInPlaceScript = "history.replaceState(history.state, '', location.pathname + (location.search ? location.search + '&' : '?') + 'measuredTestColour=2' + location.hash); true;"

    private func setBody(_ underbust: Double, _ bust: Double, waist: Double? = nil, hips: Double? = nil) {
        // Phase 520 (Fix C): and her waist and hips where the test gives them (-shopBody u/b/w/h), as the form saves them.
        let optional = [("waist", waist), ("hips", hips)].compactMap { key, value in value.map { ",\"\(key)\":\($0)" } }.joined()
        model?.bridge.storage.set("local", ["measurements": "{\"underbust\":\(underbust),\"bust\":\(bust)\(optional)}"])
    }

    /// The saved page at its own address, with every network load blocked, so
    /// the page is exactly the saved one.
    private func loadFixture(_ id: String) {
        guard let model else { return }
        let folder = (Bundle.main.resourceURL ?? Bundle.main.bundleURL).appendingPathComponent("ShopTest/fixtures", isDirectory: true)
        guard let html = try? String(contentsOf: folder.appendingPathComponent("\(id).html"), encoding: .utf8),
              let meta = try? JSONSerialization.jsonObject(with: Data(contentsOf: folder.appendingPathComponent("\(id).json"))) as? [String: Any],
              let url = URL(string: meta["url"] as? String ?? "") else {
            model.notice = "fixture \(id) is missing"
            return
        }
        // Every load blocked but the saved page itself: subresources, and any frame's document.
        // Phase 415: a pop-up window only where it would load a web address, so a window
        // the page writes itself (-shopPopup's survey, about:blank) still opens; the mock-up
        // run (38099084295) found the old rule refused it before the app saw it.
        let rules = #"""
        [{"trigger":{"url-filter":".*","resource-type":["image","style-sheet","script","font","raw","svg-document","media","ping","fetch","websocket","other"]},"action":{"type":"block"}},
         {"trigger":{"url-filter":"^https?:","resource-type":["popup"]},"action":{"type":"block"}},
         {"trigger":{"url-filter":".*","resource-type":["document"],"load-context":["child-frame"]},"action":{"type":"block"}}]
        """#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "shop-offline", encodedContentRuleList: rules) { list, error in
            Task { @MainActor in
                guard let list else {
                    model.notice = "the offline rules did not compile: \(String(describing: error))"
                    return
                }
                model.webView.configuration.userContentController.add(list)
                model.showStart = false
                model.address = url.host ?? ""
                model.webView.loadHTMLString(html, baseURL: url)
            }
        }
    }

    /// Phase 412: every load blocked, the store page's own included, before
    /// anything opens, so nothing in a test reaches a live store.
    private func goOffline(then: @escaping () -> Void) {
        guard let model else { return }
        let rules = #"[{"trigger":{"url-filter":".*"},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "shop-offline-all", encodedContentRuleList: rules) { list, error in
            Task { @MainActor in
                guard let list else {
                    model.notice = "the offline rules did not compile: \(String(describing: error))"
                    return
                }
                model.webView.configuration.userContentController.add(list)
                then()
            }
        }
    }

    /// The card as the benchmark reads it, and whether it has settled: an
    /// answer, unchanged for three reads in a row (harness.waitForCard()).
    private func readCard() {
        guard let card, !reader.isEmpty else { return }
        let script = "\(reader)\nconst card = measuredReadCard();\nreturn JSON.stringify({ card, settled: measuredCardSettled(card) });"
        card.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [weak self] result in
            Task { @MainActor in
                guard let self, let text = try? result.get() as? String,
                      let read = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
                      let cardRead = read["card"] as? [String: Any] else { return }
                let key = (try? JSONSerialization.data(withJSONObject: cardRead, options: [.sortedKeys])).flatMap { String(data: $0, encoding: .utf8) } ?? ""
                self.latest = cardRead
                if (read["settled"] as? Bool) == true && key == self.lastKey { self.sameReads += 1 } else { self.sameReads = 0 }
                self.lastKey = key
                self.settled = self.sameReads >= 2
                self.probe = self.settled ? "settled:\(key)" : "waiting"
            }
        }
    }

    // MARK: The survey

    private func sleep(_ seconds: Double) async {
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
    }

    private func js(_ view: WKWebView, _ body: String, world: WKContentWorld) async -> Any? {
        await withCheckedContinuation { done in
            view.callAsyncJavaScript(body, arguments: [:], in: nil, in: world) { result in done.resume(returning: try? result.get()) }
        }
    }

    private func emit(_ line: String) {
        FileHandle.standardOutput.write(Data((line + "\n").utf8))
        let file = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shop-survey.jsonl")
        if let handle = try? FileHandle(forWritingTo: file) {
            handle.seekToEndOfFile()
            handle.write(Data((line + "\n").utf8))
            try? handle.close()
        } else {
            try? Data((line + "\n").utf8).write(to: file)
        }
    }

    /// Each listing loaded as a first visit, given time to draw, checked for a
    /// bot wall, then read for each body, the popup reloaded per body as the
    /// benchmark does (audits/phone-pages-live-check.js loadAndRead()).
    private func runSurvey(_ config: [String: Any]) async {
        guard let model else { return }
        let listings = config["listings"] as? [[String: Any]] ?? []
        let bodies = config["bodies"] as? [[String: Any]] ?? []
        let surveyWorld = WKContentWorld.world(name: "MeasuredSizeSurvey")
        try? FileManager.default.removeItem(at: URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shop-survey.jsonl"))
        emit("MEASURED_SURVEY_START \(listings.count) listings, \(bodies.count) bodies, \(ShopModel.safariName)")
        for listing in listings {
            guard let id = listing["id"] as? String, let url = URL(string: listing["url"] as? String ?? "") else { continue }
            var row: [String: Any] = ["id": id, "url": url.absoluteString, "startedAt": ISO8601DateFormatter().string(from: Date())]
            model.showCard = false
            await sleep(1)
            // A first visit: the stores' cookies and data from earlier listings cleared.
            await model.webView.configuration.websiteDataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
            model.open(url)
            let started = Date()
            while Date().timeIntervalSince(started) < 60 && (model.pageURL == nil || model.webView.isLoading) {
                if model.loadFailed { break }
                await sleep(0.5)
            }
            row["loadSeconds"] = Int(Date().timeIntervalSince(started))
            if model.loadFailed { row["loadError"] = "the page didn't load" }
            await sleep(8)
            let drawnBy = Date().addingTimeInterval(30)
            while Date() < drawnBy {
                let drawn = await js(model.webView, "return /add to (cart|bag)/i.test(document.body ? document.body.innerText : '');", world: surveyWorld) as? Bool
                if drawn == true { break }
                await sleep(1)
            }
            let pageScript = "\(reader)\nconst text = document.body ? document.body.innerText : '';\nreturn JSON.stringify({ title: document.title.slice(0, 120), textLength: text.length, addToCart: /add to (cart|bag)/i.test(text), width: document.documentElement.clientWidth, ua: navigator.userAgent, host: location.host, url: location.href, blocked: measuredBlockedReason(document.title, text.slice(0, 3000)) });"
            if let text = await js(model.webView, pageScript, world: surveyWorld) as? String,
               let page = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] {
                row["page"] = page
                var blocked = page["blocked"] as? String
                if blocked == nil, ((page["host"] as? String) ?? "").hasPrefix("siteclosed.") { blocked = "blocked (site closed page)" }
                if let blocked { row["blocked"] = blocked }
            } else {
                row["page"] = NSNull()
            }
            if row["blocked"] == nil && row["loadError"] == nil {
                var cards: [[String: Any]] = []
                for (index, body) in bodies.enumerated() {
                    setBody(body["underbust"] as? Double ?? 0, body["bust"] as? Double ?? 0)
                    let before = generation
                    // Phase 412: the card opens out of sight, as the size bar opens it.
                    if index == 0 { model.readPage() } else { card?.reload() }
                    let opened = Date()
                    while generation == before && Date().timeIntervalSince(opened) < 15 { await sleep(0.1) }
                    let reading = Date()
                    while !settled && Date().timeIntervalSince(reading) < 30 { await sleep(0.15) }
                    var read = latest ?? [:]
                    if !settled { read["timedOut"] = true }
                    read["body"] = body["id"] as? String ?? ""
                    read["seconds"] = Double(Int(Date().timeIntervalSince(opened) * 10)) / 10
                    cards.append(read)
                }
                row["cards"] = cards
                model.showCard = false
                await sleep(1.5)
            }
            if let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), let line = String(data: data, encoding: .utf8) {
                emit("MEASURED_SURVEY \(line)")
            }
        }
        emit("MEASURED_SURVEY_DONE")
        await sleep(1)
        exit(0)
    }
    #endif
}

#if DEBUG
private struct ShopProbeLabel: View {
    @ObservedObject var hooks: ShopTestHooks

    var body: some View {
        HStack(spacing: 0) {
            Text("probe")
                .font(.system(size: 2))
                .foregroundStyle(.clear)
                .frame(width: 4, height: 4)
                .accessibilityElement()
                .accessibilityLabel(hooks.probe)
                .accessibilityIdentifier("shopCardProbe")
            Text("windows")
                .font(.system(size: 2))
                .foregroundStyle(.clear)
                .frame(width: 4, height: 4)
                .accessibilityElement()
                .accessibilityLabel(hooks.windowNotes.isEmpty ? "none" : hooks.windowNotes)
                .accessibilityIdentifier("shopPopupProbe")
            Text("loads")
                .font(.system(size: 2))
                .foregroundStyle(.clear)
                .frame(width: 4, height: 4)
                .accessibilityElement()
                .accessibilityLabel(hooks.loadNotes.isEmpty ? "none" : hooks.loadNotes)
                .accessibilityIdentifier("shopLoadProbe")
            Text("pasteboard")
                .font(.system(size: 2))
                .foregroundStyle(.clear)
                .frame(width: 4, height: 4)
                .accessibilityElement()
                .accessibilityLabel(hooks.pasteboard)
                .accessibilityIdentifier("shopPasteboardProbe")
            Text("bar reads")
                .font(.system(size: 2))
                .foregroundStyle(.clear)
                .frame(width: 4, height: 4)
                .accessibilityElement()
                .accessibilityLabel("reads:\(hooks.barReads)")
                .accessibilityIdentifier("shopBarReadsProbe")
        }
    }
}

/// Phase 441: the slow test page, served by the app itself (-shopSlowPage):
/// a store-like page sent a piece at a time, so a UI test sees the loading bar
/// fill and can press Stop. Page 1 links to page 2 and back; nothing is cached,
/// so back and forward load again, as a store's pages do.
@MainActor
final class ShopSlowPages: NSObject, WKURLSchemeHandler {
    private var live = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let id = ObjectIdentifier(task)
        live.insert(id)
        let name = url.lastPathComponent.isEmpty ? "page-1" : url.lastPathComponent
        if name == "held" {
            hold(task, url: url, id: id)
            return
        }
        let html = Data(Self.page(name).utf8)
        let headers = ["Content-Type": "text/html; charset=utf-8", "Content-Length": "\(html.count)", "Cache-Control": "no-store"]
        guard let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(response)
        // Twelve pieces, a second apart: twelve seconds a page. Phase 537 (Dan, 2026-12-03; the public copy's run 47115762750, the
        // iPad): at half a second apart (six seconds) a slow simulator finished the reload between "Stop shows" and the test's
        // tap. Debug only (this type is inside #if DEBUG; DEBUG is set only in the Debug configuration): a Release build has none.
        let pieces = 12
        let size = (html.count + pieces - 1) / pieces
        for piece in 0..<pieces {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0 * Double(piece + 1)) { [weak self] in
                guard let self, self.live.contains(id) else { return }
                let from = piece * size
                let to = min(html.count, from + size)
                if from < to { task.didReceive(html.subdata(in: from..<to)) }
                if piece == pieces - 1 {
                    self.live.remove(id)
                    task.didFinish()
                }
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        live.remove(ObjectIdentifier(task))
    }

    /// Phase 502: the held page. Its head and first line at once (so the page shows), then a line every 5 seconds, so
    /// WebKit never waits long for a byte, until 150 seconds have passed: past the bar's 30-second read and its
    /// 90-second "This page is slow to load." (RULEBOOK 497.9), as on a very slow connection.
    static let heldSeconds = 150

    private func hold(_ task: WKURLSchemeTask, url: URL, id: ObjectIdentifier) {
        let headers = ["Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"]
        guard let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(response)
        let head = """
        <!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Test store, a held page</title></head>
        <body style="font:17px -apple-system,Helvetica,sans-serif;margin:0;padding:20px;color:#222;background:#fff">
        <h1 style="font-size:26px">Test store, a held page</h1><p>Sent a line every 5 seconds.</p>
        """
        task.didReceive(Data(head.utf8))
        let steps = Self.heldSeconds / 5
        for step in 1...steps {
            DispatchQueue.main.asyncAfter(deadline: .now() + 5 * Double(step)) { [weak self] in
                guard let self, self.live.contains(id) else { return }
                task.didReceive(Data("<p>Still loading, \(5 * step) seconds.</p>".utf8))
                if step == steps {
                    task.didReceive(Data("</body></html>".utf8))
                    self.live.remove(id)
                    task.didFinish()
                }
            }
        }
    }

    static func page(_ name: String) -> String {
        let second = name == "page-2"
        let link = second ? #"<a id="other" href="page-1">Back to page 1</a>"# : #"<a id="other" href="page-2">Next page</a>"#
        let filler = (1...30).map { "<p>Row \($0) of the test store's page, sent a little at a time.</p>" }.joined()
        return """
        <!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Test store, page \(second ? 2 : 1)</title></head>
        <body style="font:17px -apple-system,Helvetica,sans-serif;margin:0;padding:20px;color:#222;background:#fff">
        <h1 style="font-size:26px">Test store, page \(second ? 2 : 1)</h1>
        <p style="font-size:22px">\(link)</p>
        \(filler)
        </body></html>
        """
    }
}
#endif
