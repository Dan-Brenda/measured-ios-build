// Phase 400: the Shop tab, the second way to use Measured Size (Dan's
// decision, 2026-10-08). Safari with the extension stays the main way; here
// she can shop inside the app: seven store shortcuts, an address bar for any
// store, back and forward, "Your size" (the extension's own card, read only
// when she taps it) and "Open in Safari" on any page. A store that works best
// in Safari shows a banner saying so.
//
// Adaptive from the start: on iPhone (compact width) the address bar is at the
// top and the buttons along the bottom, as in Safari, and the card is a sheet;
// on iPad (regular width) everything sits in one bar at the top, and the card
// is a popover beside "Your size", as Safari shows an extension on iPad.
//
// Phase 412 (Dan's decisions, 2026-10-09): the Shop tab is the heart of the
// app, and the tab it opens on. Its home lists every store Measured Size reads
// as a searchable grid, her favourite and recent stores first, and a small
// card offering the Safari extension, which she can close (the full steps are
// under About). On a page, the size bar along the bottom (ShopSizeBar) takes
// the place of "Your size"; back, forward, the stores, share and Open in
// Safari stay in reach.
//
// Phase 415 (Dan's decisions, 2026-10-10, after he and Caitlin got stuck):
// - Never stuck. Inside a store the app's tab bar steps aside, so nothing
//   covers the browser's own back, forward, share and Open in Safari; "Stores"
//   is always at the top left and goes back to the stores (tapping Shop again,
//   built first, could never be tapped inside a store and is not kept). A store's pop-ups stay usable and closable: a window it
//   opens comes up over the page with a Done button, its alerts are iOS's own,
//   and its text-message links open Messages (ShopModel).
// - An inviting, personal Shop home: her favourites first, the stores in
//   sections with their initials in the rose's family, a header in the brand's
//   colours, and the search at the bottom, within reach of her thumb on every
//   iPhone (Dan's decision 7).
// - Find my size impossible to miss: a bold bar in the rose along the bottom
//   of a page, with a small bra and clear words; it reads each page as it
//   loads (Dan's decision 10) and shows her size there.
// - The first time she opens Shop, and the first time her size shows on a
//   page, a short hint, once (HintBubble).
//
// Phase 441 (Dan, 2026-10-18, on build 90, and his change in the session):
// - Inside a store the address is a page title, not a field (people tapped it
//   expecting to type): the store's domain, centred, with a small lock, plain
//   and muted. Tapping it, or the "…" button beside it, opens the page menu:
//   Copy link, Share… and Open in Safari. To go to another store she taps
//   Stores, where the search takes an address.
// - The page shows it's loading: a thin rose bar along the top bar's bottom
//   edge (ShopLoadingBar), and Reload is Stop meanwhile.
// - Open in Safari along the bottom is a clear button with its name, "Safari".

import SwiftUI
import WebKit

struct ShopView: View {
    @ObservedObject var model: ShopModel
    @ObservedObject var mySizes: MySizesModel
    @ObservedObject var places: ShopPlaces
    /// Phase 502: "Your size at [Brand]" in the search: My sizes, at that brand (RootView).
    var openBrand: (String) -> Void = { _ in }
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var showGuide = false
    /// Phase 502 (run 3): "Find your store", full screen; here rather than on the Shop home, so a store opening from the
    /// search (which takes the Shop home away) never removes the view that presents it.
    @State private var searching = false
    /// What to do once the search has gone: open the store or the brand she chose there.
    @State private var afterSearch: (() -> Void)?

    private var regular: Bool { sizeClass == .regular }

    var body: some View {
        VStack(spacing: 0) {
            if !model.showStart { topBar }
            if let notice = model.notice {
                WholeWords(notice)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .accessibilityIdentifier("shopNotice")
            }
            // Phase 455 (Dan, build 96): a row of its own above the page, never over it, until she closes it
            // for that store (remembered, ShopPlaces).
            if let flag = model.flag, !places.bannerClosed(flag) { banner(flag) }
            ZStack(alignment: .top) {
                ShopPageView(model: model)
                    .opacity(model.showStart ? 0 : 1)
                    .accessibilityHidden(model.showStart)
                if model.showStart {
                    ShopHomeView(model: model, places: places, openGuide: { showGuide = true }, openBrand: openBrand,
                                 openSearch: { searching = true })
                } else if model.loadFailed {
                    VStack(spacing: 12) {
                        Text("This page didn't load.").foregroundStyle(Theme.ink)
                        Button("Try again") { model.reload() }.tint(Theme.rose)
                        Button("Back to the stores") { model.home() }.tint(Theme.rose)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Theme.page)
                }
                if model.linkCopied && !model.showStart {
                    Label("Link copied", systemImage: "checkmark")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.cream)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(Capsule().fill(Theme.iconRose))
                        .padding(.top, 10)
                        .transition(.opacity)
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("shopLinkCopied")
                }
                // Phase 452: developer mode only: a page saved for testing, or why it wasn't.
                if model.developerMode, let note = model.captureNote, !model.showStart {
                    Text(note)
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.cream)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Capsule().fill(Theme.iconRose))
                        .padding(.top, 52)
                        .accessibilityIdentifier("shopCaptureNote")
                }
            }
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: model.linkCopied)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            // The card waits here, out of sight behind the page, while it reads
            // (ShopCard); tapping the bar shows it in the sheet or the popover.
            // Phase 415: a background, so its 640 points never make the screen
            // taller than the phone (the mock-ups' iPhone 17e pushed the bars
            // under the status bar and off the bottom when it was laid out).
            .background(alignment: .top) {
                ShopCardHost(card: model.card, parking: true)
                    .frame(width: regular ? 320 : nil, height: 640)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
            .clipped()
            .overlay(alignment: .bottom) {
                VStack(spacing: 8) {
                    if showsSizeHint {
                        // Phase 520 (RULEBOOK words E26 and N5): the hint for any item, with no line explaining the reading.
                        HintBubble(text: "Your size shows here.",
                                   detail: "Tap the bar for sister sizes, stock and the full card.",
                                   arrow: .down, close: { places.saw(hint: "size") })
                            .frame(maxWidth: 420)
                            .padding(.horizontal, 16)
                            .accessibilityIdentifier("hintSize")
                    }
                    if regular && showsBar {
                        sizeBar
                            .frame(maxWidth: 560)
                            .padding(.horizontal, 24)
                            .padding(.bottom, 20)
                    }
                }
            }
            if !regular && showsBar { sizeBar }
            if !regular && !model.showStart { bottomBar }
        }
        .background(Theme.page)
        // Phase 502 (run 3, ANSWERS_502_RUN3.md): hidden, on the stores as inside a store. It held only the system search,
        // now the app's own bar (ShopHomeView), and left about 115 points empty above the band, which round 3 doesn't draw.
        .toolbar(.hidden, for: .navigationBar)
        // Phase 415: inside a store the tab bar steps aside (Dan's decision 6).
        .toolbar(model.showStart ? .visible : .hidden, for: .tabBar)
        .animation(.easeInOut(duration: 0.2), value: model.showStart)
        .overlay(alignment: .bottomLeading) { model.testHooks.probeView }
        .sheet(isPresented: $model.showMeasurements, onDismiss: { model.measurementsClosed() }) {
            MySizesFormView(model: mySizes)
        }
        // Phase 452: the share sheet for a page saved for testing (developer mode only).
        .sheet(item: $model.captureToShare) { kept in
            ActivityView(items: [kept.file])
        }
        .sheet(item: $model.popup) { popup in
            ShopPopupSheet(popup: popup, close: { model.closePopup() })
                .onAppear { model.popupShown() }
        }
        .fullScreenCover(isPresented: $searching, onDismiss: searchClosed) {
            ShopSearchView(model: model, places: places, close: { searching = false }, openStore: { store in
                afterSearch = { model.open(store.url) }
                searching = false
            }, openBrand: { id in
                afterSearch = { openBrand(id) }
                searching = false
            })
        }
        .sheet(isPresented: $showGuide) {
            NavigationStack {
                SetupGuideView(openMySizes: { showGuide = false }, openShop: { showGuide = false })
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { showGuide = false }
                            .accessibilityIdentifier("shopGuideDone")
                    }
                }
            }
        }
        .onAppear { model.refreshExtensionState() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { model.refreshExtensionState() }
        }
        .onChange(of: model.showCard) { _, shown in
            if !shown { model.cardClosed() }
        }
    }

    private var showsBar: Bool { !model.showStart && model.bar != .hidden }

    /// Phase 502 (run 3): the search has gone (Cancel, go, a store or a brand). Still on the stores, what she typed goes
    /// with it; then the store or the brand she chose opens, now that nothing is sliding away over it.
    private func searchClosed() {
        let next = afterSearch
        afterSearch = nil
        if model.showStart {
            model.address = ""
            model.notice = nil
        }
        next?()
    }

    /// Phase 415: the hint over the bar, the first time it reads a page.
    private var showsSizeHint: Bool {
        guard showsBar, !model.showCard, places.shows(hint: "size") else { return false }
        switch model.bar {
        case .answer, .reading: return true
        default: return false
        }
    }

    // MARK: The size bar, and the card it opens

    private var sizeBar: some View {
        ShopSizeBar(model: model, regular: regular)
            .popover(isPresented: $model.showCard, arrowEdge: .bottom) {
                ShopCardView(model: model)
                    // On iPad, the extension's 300 px card in a popover, as in Safari.
                    .frame(minWidth: 320, idealWidth: 320, idealHeight: 600)
                    .presentationCompactAdaptation(.sheet)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
    }

    // MARK: The bars

    /// Phase 441: the page title, the store's domain with a small lock, plain
    /// and muted, centred; tapping it opens the page menu. Not a field: the
    /// address can't be typed here (Stores, then the search, takes one).
    private var pageTitle: some View {
        Menu { pageMenu } label: {
            HStack(spacing: 5) {
                if model.webPageURL?.scheme == "https" {
                    Image(systemName: "lock.fill")
                        .font(.caption2)
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                // Theme.soft, not Theme.muted: muted is 4.0:1 on the light page, short of
                // the 4.5:1 small text needs; soft is still quieter than the page's ink.
                Text(model.displayHost)
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
                    .lineLimit(1)
                    .truncationMode(.middle)
            }
            .frame(maxWidth: .infinity, minHeight: 40)
            .contentShape(Rectangle())
        }
        .accessibilityLabel(model.displayHost)
        .accessibilityHint("Opens a menu to copy the link, share it, or open the page in Safari.")
        .accessibilityIdentifier("shopPageTitle")
    }

    /// Phase 441: the page menu, from the title or the "…" button.
    @ViewBuilder private var pageMenu: some View {
        Button { model.copyLink() } label: { Label("Copy link", systemImage: "doc.on.doc") }
        if let url = model.webPageURL {
            ShareLink(item: url) { Label("Share…", systemImage: "square.and.arrow.up") }
        } else {
            Button {} label: { Label("Share…", systemImage: "square.and.arrow.up") }
                .disabled(true)
        }
        Button { model.openOutside() } label: { Label("Open in Safari", systemImage: "safari") }
            .disabled(model.webPageURL == nil)
        // Phase 452: developer mode only (About, the version tapped seven times).
        if model.developerMode {
            Divider()
            Button { model.savePageForTesting() } label: { Label("Save page for testing", systemImage: "square.and.arrow.down") }
                .disabled(model.webPageURL == nil)
                .accessibilityIdentifier("shopSavePageForTesting")
        }
    }

    /// Phase 441: the one clear "…" button beside the title, opening the same menu.
    private var moreButton: some View {
        Menu { pageMenu } label: {
            Image(systemName: "ellipsis.circle")
                .font(.title3)
                .frame(minWidth: 44, minHeight: 40)
                .contentShape(Rectangle())
        }
        .tint(Theme.rose)
        .accessibilityLabel("More")
        .accessibilityHint("Copy the link, share it, or open the page in Safari.")
        .accessibilityIdentifier("shopMore")
    }

    /// Phase 441: Reload, and Stop while the page loads.
    @ViewBuilder private var reloadButton: some View {
        if model.isLoading {
            Button { model.stop() } label: {
                Image(systemName: "xmark").font(.body.weight(.medium)).frame(minWidth: 44, minHeight: 40)
            }
            .tint(Theme.rose)
            .accessibilityLabel("Stop")
            .accessibilityIdentifier("shopStop")
        } else {
            Button { model.reload() } label: {
                Image(systemName: "arrow.clockwise").font(.body.weight(.medium)).frame(minWidth: 44, minHeight: 40)
            }
            .tint(Theme.rose)
            .accessibilityLabel("Reload")
            .accessibilityIdentifier("shopReload")
        }
    }

    /// Phase 415: "Stores", always at the top left inside a store. Phase 441: then
    /// the page title, centred, Reload (Stop) and "…"; the loading bar along the
    /// bar's bottom edge. On iPad back, forward, share and Open in Safari too.
    private var topBar: some View {
        HStack(spacing: regular ? 12 : 0) {
            HStack(spacing: 12) {
                storesButton
                if regular {
                    backButton
                    forwardButton
                }
            }
            .frame(minWidth: regular ? 0 : 88, alignment: .leading)
            pageTitle
                .padding(.horizontal, 6)
            HStack(spacing: regular ? 12 : 0) {
                reloadButton
                moreButton
                if regular {
                    shareButton
                    openInSafariButton(labelled: true)
                }
            }
            .frame(minWidth: regular ? 0 : 88, alignment: .trailing)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 6)
        .background(Theme.page)
        .overlay(alignment: .bottom) { ShopLoadingBar(progress: model.loadProgress) }
        // Phase 520 (the 1.1.0 audit, known item 2): no larger than the largest standard size, as iOS's own bars, so
        // "Stores" and the page's address have room at the accessibility sizes ("Stor/es", "a…m").
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    /// The browser's own controls, along the bottom on iPhone, with nothing over them.
    private var bottomBar: some View {
        HStack(spacing: 0) {
            backButton
            Spacer(minLength: 4)
            forwardButton
            Spacer(minLength: 4)
            shareButton
            Spacer(minLength: 4)
            openInSafariButton(labelled: false)
        }
        .font(.title3)
        .padding(.horizontal, 32)
        .padding(.top, 8)
        .padding(.bottom, 4)
        .background(Theme.page.shadow(.drop(color: .black.opacity(0.06), radius: 2, y: -1)))
    }

    private var backButton: some View {
        Button { model.back() } label: { Image(systemName: "chevron.backward").frame(minWidth: 44, minHeight: 40) }
            .disabled(!model.canGoBack || model.showStart)
            .tint(Theme.rose)
            .accessibilityLabel("Back")
            .accessibilityIdentifier("shopBack")
    }

    private var forwardButton: some View {
        Button { model.forward() } label: { Image(systemName: "chevron.forward").frame(minWidth: 44, minHeight: 40) }
            .disabled(!model.canGoForward || model.showStart)
            .tint(Theme.rose)
            .accessibilityLabel("Forward")
            .accessibilityIdentifier("shopForward")
    }

    private var storesButton: some View {
        Button { model.home() } label: {
            HStack(spacing: 3) {
                Image(systemName: "chevron.backward")
                    .font(.body.weight(.semibold))
                Text("Stores")
                    .font(.body.weight(.semibold))
                    .lineLimit(1)
                    .fixedSize()
            }
            .foregroundStyle(Theme.rose)
            .frame(minHeight: 40)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Stores")
        .accessibilityHint("Back to the list of stores.")
        .accessibilityIdentifier("shopStores")
    }

    /// Share the page she is on (its address, through iOS's own share sheet).
    @ViewBuilder private var shareButton: some View {
        if !model.showStart, let url = model.pageURL, url.scheme == "https" || url.scheme == "http" {
            ShareLink(item: url) { Image(systemName: "square.and.arrow.up").frame(minWidth: 44, minHeight: 40) }
                .tint(Theme.rose)
                .accessibilityLabel("Share")
                .accessibilityIdentifier("shopShare")
        } else {
            Button {} label: { Image(systemName: "square.and.arrow.up").frame(minWidth: 44, minHeight: 40) }
                .disabled(true)
                .accessibilityLabel("Share")
                .accessibilityIdentifier("shopShare")
        }
    }

    /// Phase 441: a clear, standard button with its name: Safari's compass and
    /// "Safari" on iPhone, "Open in Safari" on iPad.
    private func openInSafariButton(labelled: Bool) -> some View {
        Button { model.openOutside() } label: {
            Label(labelled ? "Open in Safari" : "Safari", systemImage: "safari")
                .font(.subheadline.weight(.semibold))
                .lineLimit(1)
        }
        .buttonStyle(.bordered)
        .buttonBorderShape(.capsule)
        .tint(Theme.rose)
        .disabled(model.showStart || model.webPageURL == nil)
        .accessibilityLabel("Open in Safari")
        .accessibilityHint("Opens this page outside the app, in the store's app if you have it.")
        .accessibilityIdentifier("shopOpenInSafari")
    }

    // MARK: The banner on a store that works best in Safari

    /// Phase 455 (Dan, build 96: on ThirdLove it couldn't be closed and sat where the store's header and
    /// search were): a close button, remembered for that store, and the banner a row of its own between
    /// the top bar and the page, so the page starts below it.
    private func banner(_ flag: ShopFlag) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 8) {
                WholeWords(ShopBanner.text(model.extensionState))
                    .font(.subheadline)
                    .foregroundStyle(Theme.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button { places.closeBanner(flag) } label: {
                    Image(systemName: "xmark")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.soft)
                        .frame(minWidth: 44, minHeight: 44)
                        .contentShape(Rectangle())
                }
                .padding(.top, -12)
                .padding(.trailing, -10)
                .accessibilityLabel("Close")
                .accessibilityHint("Hides this note for this store.")
                .accessibilityIdentifier("shopBannerClose")
            }
            HStack(spacing: 10) {
                if model.extensionState != .off {
                    Button("Open in Safari") { model.openOutside() }
                        .buttonStyle(.borderedProminent)
                        .tint(Theme.iconRose)
                }
                if model.extensionState == .off && model.canOpenSafariSettings {
                    Button("Safari settings") { model.openSafariSettings() }
                        .buttonStyle(.borderedProminent)
                        .tint(Theme.iconRose)
                }
                if model.extensionState != .on {
                    Button("Set up") { showGuide = true }
                        .buttonStyle(.bordered)
                        .tint(Theme.rose)
                }
            }
            .font(.subheadline.weight(.semibold))
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.blush))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.blushLine))
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("shopBanner")
    }
}

/// Phase 415: a window a store's page opens (a survey, a sign-up, a size
/// guide), over the page with a Done button that always closes it, as Safari
/// opens it in a tab of its own. The page's own "close" (window.close()) closes
/// it too (ShopModel.webViewDidClose).
struct ShopPopupSheet: View {
    let popup: ShopPopup
    let close: () -> Void

    var body: some View {
        NavigationStack {
            ShopPopupPage(view: popup.view)
                .ignoresSafeArea(edges: .bottom)
                .navigationTitle(popup.host)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done", action: close)
                            .fontWeight(.semibold)
                            .tint(Theme.rose)
                            .accessibilityIdentifier("shopPopupDone")
                    }
                }
        }
        .accessibilityIdentifier("shopPopup")
    }
}

/// Phase 441: the loading bar, a thin rose line along the top bar's bottom
/// edge. It fills as the page loads and fades when it's done; with Reduce
/// Motion it shows and hides with no animation.
struct ShopLoadingBar: View {
    let progress: Double?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geometry in
            if let progress {
                Rectangle()
                    .fill(Theme.rose)
                    .frame(width: geometry.size.width * min(max(progress, 0), 1), height: 3)
                    .transition(.opacity)
                    .accessibilityElement()
                    .accessibilityLabel("Loading")
                    .accessibilityIdentifier("shopLoading")
            }
        }
        .frame(height: 3)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.25), value: progress)
        .allowsHitTesting(false)
    }
}

struct ShopPopupPage: UIViewRepresentable {
    let view: WKWebView

    func makeUIView(context: Context) -> WKWebView { view }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
