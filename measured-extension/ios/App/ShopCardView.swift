// Phase 400: the card, in a sheet on iPhone and a popover on iPad. It is the
// extension's own popup.html, popup.css and popup.js, served from the Safari
// extension inside the app, so the Shop tab shows the same card as Safari:
// the same markup, styles and answers (no sizing in Swift).
//
// ios/shop/shop-bridge.js goes in front of popup.html and answers its
// chrome.* calls through ShopBridge. Opening the card is what reads the page,
// as tapping the extension does in Safari.
//
// Phase 412: one card for the Shop tab (ShopCard), made once and kept. When
// she asks for her size (the size bar), the card opens out of sight, behind
// the store page, exactly as tapping the extension opens it, and the bar is
// read from it (ios/shop/size-bar.js); tapping the bar shows that same card,
// already drawn, in the sheet or the popover, so nothing is read twice and
// the bar and the card can never disagree.

import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

/// The Shop tab's one card: the web view holding popup.html, and where it is shown.
@MainActor
final class ShopCard: NSObject, WKURLSchemeHandler, WKNavigationDelegate, WKUIDelegate {
    static let scheme = "measuredsize-ext"
    static let start = URL(string: "measuredsize-ext://extension/popup.html")!

    private let bridge: ShopBridge
    private let testHooks: ShopTestHooks
    private(set) var view: WKWebView?
    /// Where the card waits out of sight, behind the store page (ShopCardHost).
    weak var parking: ShopCardHostView?
    /// How many times popup.html has finished loading: each is the card starting over.
    private(set) var loads = 0
    /// Phase 419: added to the bridge's setup line; only the UI tests' stand-in for Safari's own extension sets it
    /// (SharingProbe.swift).
    var setupExtra = ""

    /// The bridge's setup line. Phase 452: in developer mode, with chrome.runtime.sendNativeMessage, which the card's
    /// "Save page for testing" and self-checks hand a page to (ShopBridge's "native" op, DeveloperCaptures.swift);
    /// a shopper's card has none, as before.
    private var setupLine: String {
        // Phase 508: and, in a Debug build launched with the flag on, the flag (AppFlags.popupSetup).
        ShopFiles.bridgeSource(role: "popup", extra: (DeveloperMode.isOn ? ", nativeMessaging: true" : "") + setupExtra + AppFlags.popupSetup)
    }

    /// Phase 452: developer mode turned on or off: the card's setup line follows from its next load.
    func developerModeChanged() {
        guard let view else { return }
        let controller = view.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: setupLine, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
    }

    init(bridge: ShopBridge, testHooks: ShopTestHooks) {
        self.bridge = bridge
        self.testHooks = testHooks
        super.init()
    }

    /// The card's web view, made the first time.
    func made() -> WKWebView {
        if let view { return view }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.setURLSchemeHandler(self, forURLScheme: Self.scheme)
        config.dataDetectorTypes = []
        let controller = config.userContentController
        controller.addUserScript(WKUserScript(source: setupLine, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
        controller.addScriptMessageHandler(bridge, contentWorld: .page, name: ShopBridge.popupHandler)
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 640), configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.keyboardDismissMode = .interactive
        web.accessibilityIdentifier = "shopCard"
        #if DEBUG
        web.isInspectable = true
        #endif
        view = web
        bridge.card = web
        testHooks.cardOpened(web)
        return web
    }

    /// Opens the card afresh for the page she is on, as tapping the extension
    /// opens its popup: popup.html loads, asks the page, and draws its answer.
    func open() {
        let card = made()
        if card.superview == nil { parking?.adopt(card) }
        card.load(URLRequest(url: Self.start))
    }

    /// The card back in its place out of sight, once the sheet or popover has let it go.
    func park() {
        guard let view, view.superview == nil else { return }
        parking?.adopt(view)
    }

    /// The size bar, read from the card as it is drawn now (ios/shop/size-bar.js):
    /// the bar's text, as JSON, and what it says.
    func readBar() async -> (key: String, bar: ShopBarReading)? {
        guard let view, !ShopFiles.sizeBar.isEmpty else { return nil }
        let script = "\(ShopFiles.sizeBar)\n;return JSON.stringify(measuredSizeBar());"
        let text: String? = await withCheckedContinuation { done in
            view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                done.resume(returning: (try? result.get()) as? String)
            }
        }
        guard let text, let bar = try? JSONDecoder().decode(ShopBarReading.self, from: Data(text.utf8)) else { return nil }
        return (text, bar)
    }

    // MARK: The extension's files, from the extension inside the app

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "extension", let data = ExtensionFiles.data(String(url.path.dropFirst())) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let type = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": type, "Content-Length": String(data.count), "Cache-Control": "no-store",
        ])!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == Self.scheme {
            // The popup itself (opening it again starts it over: its ports close, as when a popup closes).
            if action.targetFrame?.isMainFrame ?? false, webView.url != nil, url.fragment == nil { bridge.cardWentAway() }
            return decisionHandler(.allow)
        }
        if action.navigationType == .linkActivated { bridge.openLink(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loads += 1
        testHooks.cardLoaded()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: WKUIDelegate

    /// The card's links open in a new tab in the browser: here, in the store page.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme != Self.scheme { bridge.openLink(url) }
        return nil
    }
}

/// A place the card can be shown in: out of sight behind the page, or in the sheet.
final class ShopCardHostView: UIView {
    func adopt(_ card: WKWebView) {
        guard card.superview !== self else { return }
        card.removeFromSuperview()
        card.frame = bounds
        card.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(card)
    }
}

/// The card's place in SwiftUI. `parking` is its place out of sight, behind
/// the store page, where it reads; otherwise it is the sheet's or popover's.
struct ShopCardHost: UIViewRepresentable {
    let card: ShopCard
    var parking = false

    func makeCoordinator() -> ShopCard { card }

    func makeUIView(context: Context) -> ShopCardHostView {
        let host = ShopCardHostView()
        host.backgroundColor = .clear
        if parking {
            card.parking = host
            if let view = card.view, view.superview == nil { host.adopt(view) }
        } else {
            host.adopt(card.made())
        }
        return host
    }

    func updateUIView(_ host: ShopCardHostView, context: Context) {
        if parking, let view = card.view, view.superview == nil { host.adopt(view) }
    }

    static func dismantleUIView(_ host: ShopCardHostView, coordinator: ShopCard) {
        let wasParking = coordinator.parking === host
        for view in host.subviews { view.removeFromSuperview() }
        if wasParking {
            coordinator.parking = nil
        } else {
            // The sheet or popover closed: the card goes back out of sight, still drawn.
            DispatchQueue.main.async { coordinator.park() }
        }
    }
}

/// The full card, in the sheet on iPhone and the popover on iPad.
struct ShopCardView: View {
    @ObservedObject var model: ShopModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Spacer()
                Button("Done") { dismiss() }
                    .fontWeight(.semibold)
                    .tint(Theme.rose)
                    .accessibilityIdentifier("shopCardDone")
            }
            .padding(.horizontal, 18)
            .padding(.top, 14)
            .padding(.bottom, 2)
            ShopCardHost(card: model.card)
                .ignoresSafeArea(edges: .bottom)
                // Phase 470 (Dan's addendum): a card already drawn catches up with the shape chosen since.
                .onAppear { model.card.view?.evaluateJavaScript("typeof shapeGuideRefresh === 'function' && void shapeGuideRefresh(); 0", completionHandler: nil) }
        }
        // The card's own page colour (popup.css --page), and since Phase 418 its dark one
        // in dark appearance: the light header sat over the dark card before.
        .background(Color(light: 0xFBEFEA, dark: 0x1E1917))
    }
}
