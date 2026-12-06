// Phase 406: the pictures for the step-by-step guides, the app's own setup
// guide and measuredsize.com/help/, in the simulator, on the iPhone and the
// iPad. Each picture is the whole screen at the moment before the step's tap,
// kept with the frames (in points) of what that step taps, so the outline on
// the guide's picture sits exactly on it, and with the screen's accessibility
// tree, so each step can quote the words iOS shows.
//
// Both ways to switch the extension on: the "Safari settings" button iOS 26.2
// and later let an app offer (the Shop tab's banner has it; the guide gets one
// in this phase), and Settings > Apps > Safari > Extensions, the way on iOS 18
// to 26.1. Then the two stores to allow in Settings, Safari's menu and question
// on one bra listing, the popup and the card, and the Shop tab.
//
// Phase 421 (the help pictures refresh): the finished app and card. Safari's
// card as it is now (More, "Show me on the page", the size pill on Target, the
// card in dark mode); the iPad's menu row looked for inside the popover for up
// to 30 s and tapped by its frame (Phase 413's plan,
// docs/archive/phase413-vs-stock/guide-retakes-plan.md), so the iPad's form
// and card are photographed on the listing; target.com allowed in Settings and
// gap.com left at Ask, so Safari's own question is photographed on a gap.com
// store (Old Navy), not on target.com (Dan's decision 2 at the merge of 406);
// the app's welcome, Home, first-time hints and My sizes; the Shop tab with
// its tabs Home, Shop, My sizes, About, the Stores button, the Safari card and
// "Show me on the page" in its card.
//
// It never runs on a pull request: it is skipped unless the test runner is
// given MEASURED_GUIDE_SCREENS=1, which ios.yml's "record guide" input passes
// on (TEST_RUNNER_MEASURED_GUIDE_SCREENS). It asserts nothing; it records. Two
// live pages only (the Target listing, as Phase 397's and 401's probes load
// one, and the Old Navy listing for Safari's question); the Shop tab's pictures
// use the saved store pages its own tests use.

import XCTest

final class GuideScreenProbe: XCTestCase {
    /// The listing the other guides show (the retailer benchmark's
    /// target-1001343491; the Android and computer pictures use it too).
    static let listing = "https://www.target.com/p/utopia-full-coverage-contour-bra-warm-neutral-38ddd/-/A-1001343491"
    /// Phase 421: a gap.com store's bra listing, for Safari's own question
    /// (Phase 413's plan: the Lace Balconette Bra, band and cup sizes).
    static let gapListing = "https://oldnavy.gap.com/browse/product.do?pid=800564032"
    /// The app's tabs (ShopUITests.tabNames).
    static let tabNames = ["Home", "Shop", "Saved", "My sizes", "About"]

    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    private var device: String { pad ? "ipad" : "iphone" }

    override func setUpWithError() throws {
        guard ProcessInfo.processInfo.environment["MEASURED_GUIDE_SCREENS"] == "1" else {
            throw XCTSkip("set TEST_RUNNER_MEASURED_GUIDE_SCREENS=1 (ios.yml's record_guide) to record the guides' pictures")
        }
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
        XCUIDevice.shared.appearance = .light
    }

    // MARK: Keeping a picture

    /// The whole screen, the frames of `marks`, and the accessibility tree.
    private func keep(_ name: String, _ app: XCUIApplication, marks: [XCUIElement] = []) {
        let shot = XCUIScreen.main.screenshot()
        let picture = XCTAttachment(screenshot: shot)
        picture.name = "guide-\(device)-\(name).png"
        picture.lifetime = .keepAlways
        add(picture)
        var frames: [[String: Any]] = []
        for mark in marks where mark.exists {
            let f = mark.frame
            frames.append(["label": mark.label, "x": Double(f.minX), "y": Double(f.minY), "w": Double(f.width), "h": Double(f.height)])
        }
        let info: [String: Any] = [
            "name": name, "device": device,
            "width": Double(shot.image.size.width), "height": Double(shot.image.size.height), "scale": Double(shot.image.scale),
            "marks": frames,
        ]
        if let data = try? JSONSerialization.data(withJSONObject: info, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) {
            let note = XCTAttachment(string: text)
            note.name = "guide-\(device)-\(name).json"
            note.lifetime = .keepAlways
            add(note)
        }
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = "guide-\(device)-\(name).txt"
        tree.lifetime = .keepAlways
        add(tree)
    }

    /// The element labelled `label` (exactly, then containing it), scrolling until it can be tapped.
    private func find(_ app: XCUIApplication, _ label: String, swipes: Int = 10) -> XCUIElement? {
        let predicates = [NSPredicate(format: "label == %@", label), NSPredicate(format: "label BEGINSWITH %@", label)]
        for _ in 0...swipes {
            for predicate in predicates {
                for query in [app.cells, app.buttons, app.staticTexts, app.switches] {
                    let hit = query.matching(predicate).firstMatch
                    if hit.exists && hit.isHittable { return hit }
                }
            }
            app.swipeUp()
        }
        return nil
    }

    /// Keeps the screen with `label` outlined, then taps it.
    @discardableResult
    private func step(_ app: XCUIApplication, _ label: String, _ name: String, wait: UInt32 = 2) -> Bool {
        guard let hit = find(app, label) else {
            keep("\(name)-not-found", app)
            return false
        }
        keep(name, app, marks: [hit])
        hit.tap()
        sleep(wait)
        return true
    }

    private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    private func waitFor(_ element: XCUIElement, _ format: String, timeout: TimeInterval) -> Bool {
        let done = XCTNSPredicateExpectation(predicate: NSPredicate(format: format), object: element)
        return XCTWaiter().wait(for: [done], timeout: timeout) == .completed
    }

    /// The app's row of tabs, left to right (ShopUITests.tabRow: the iPad's floating
    /// tabs are not a tab bar, and name each tab twice).
    private func tab(_ app: XCUIApplication, _ name: String) -> XCUIElement? {
        let found = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", Self.tabNames)).allElementsBoundByIndex
            .filter { $0.exists && $0.isHittable }
        guard let anchor = found.first(where: { $0.label == "Home" }) ?? found.first(where: { $0.label == "About" }) else { return nil }
        return found.first { $0.label == name && abs($0.frame.midY - anchor.frame.midY) < 30 }
    }

    private func dismissSafariCards(_ safari: XCUIApplication) {
        for label in ["Not Now", "Continue shopping", "Close", "No Thanks"] {
            let button = safari.buttons[label].firstMatch
            if button.exists && button.isHittable { button.tap(); sleep(1) }
        }
    }

    private func openSettingsAtMeasuredSize(_ settings: XCUIApplication) -> Bool {
        settings.terminate()
        settings.launch()
        sleep(2)
        for label in ["Apps", "Safari", "Extensions", "Measured Size"] {
            guard let hit = find(settings, label) else { return false }
            hit.tap()
            sleep(2)
        }
        return true
    }

    // MARK: Safari's card

    /// Safari's menu button: iPhone, the Page Menu at the left of the address bar;
    /// iPad, Manage Extensions at its right end (Phase 401's probe).
    private func menuButton(_ safari: XCUIApplication) -> XCUIElement {
        if pad {
            let hits = safari.buttons.matching(NSPredicate(format: "label == 'Manage Extensions'"))
            return (0..<hits.count).map { hits.element(boundBy: $0) }.first { $0.exists && $0.isHittable && $0.frame.minY < 140 } ?? hits.firstMatch
        }
        return safari.buttons["Page Menu"].firstMatch
    }

    /// The menu's Measured Size row. Phase 413's plan: looked for for up to 30 s (the
    /// iPad's tree took 7 to 11 s to read on a store page), inside the popover first,
    /// never the size pill on the page ("Measured Size: find my size").
    /// Phase 431: never Safari's own toolbar either. On the iPad, once a store is allowed,
    /// the address bar carries a "Measured Size" button too (y 32); run 38481218837 pressed
    /// it instead of the menu's row, which closed the menu, so no popover opened.
    private func extensionRow(_ safari: XCUIApplication, seconds: TimeInterval = 30) -> XCUIElement? {
        let predicate = NSPredicate(format: "label BEGINSWITH 'Measured Size' AND NOT (label CONTAINS[c] 'find my size')")
        let deadline = Date().addingTimeInterval(seconds)
        repeat {
            for query in [safari.popovers.cells, safari.cells, safari.menuItems, safari.popovers.buttons, safari.buttons] {
                let hits = query.matching(predicate).allElementsBoundByIndex
                if let hit = hits.first(where: { $0.exists && $0.frame.height > 0 && $0.frame.height < 90 && ($0.isHittable || pad) && !(pad && $0.frame.maxY <= 80) }) {
                    return hit
                }
            }
            sleep(1)
        } while Date() < deadline
        return nil
    }

    /// Taps an element, by its frame when XCUITest calls it not hittable (the iPad's popover row).
    private func press(_ hit: XCUIElement) {
        if hit.isHittable { hit.tap() } else { hit.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    }

    /// Opens Measured Size from Safari's menu, keeping the button and the row when `name` is given.
    /// Two tries: the iPhone's row was missed once in Phase 420's runs.
    @discardableResult
    private func openFromMenu(_ safari: XCUIApplication, keepAs name: String? = nil) -> Bool {
        for attempt in 1...2 {
            let opener = menuButton(safari)
            guard opener.waitForExistence(timeout: 15) else { keep("\(name ?? "menu")-no-button-\(attempt)", safari); continue }
            if let name, attempt == 1 { keep("\(name)-button", safari, marks: [opener]) }
            opener.tap()
            sleep(2)
            if let row = extensionRow(safari) {
                if let name { keep("\(name)-row", safari, marks: [row]) }
                press(row)
                sleep(3)
                return true
            }
            keep("\(name ?? "menu")-row-not-found-\(attempt)", safari)
            // Close the menu and try once more.
            safari.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap()
            sleep(2)
        }
        return false
    }

    /// Safari's own card: the extension's popup, a web view titled Measured Size.
    private func card(_ safari: XCUIApplication) -> XCUIElement {
        safari.webViews.matching(NSPredicate(format: "label == 'Measured Size'")).firstMatch
    }

    private func closeCard(_ safari: XCUIApplication) {
        let done = safari.buttons["Done"].firstMatch
        if done.exists && done.isHittable {
            done.tap()
        } else if pad {
            safari.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.92)).tap()
        } else {
            card(safari).swipeDown(velocity: .fast)
        }
        sleep(2)
    }

    /// The size pill on a Target listing: a button in a closed shadow root.
    private func pill(_ safari: XCUIApplication) -> XCUIElement {
        safari.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == 'Measured Size: find my size'")).firstMatch
    }

    /// Something in the card by its words, scrolling the card until it can be tapped.
    private func inCard(_ safari: XCUIApplication, _ label: String) -> XCUIElement? {
        let popup = card(safari)
        let predicate = NSPredicate(format: "label BEGINSWITH %@", label)
        for _ in 0..<6 {
            for query in [popup.buttons, popup.staticTexts, popup.links, popup.switches, popup.checkBoxes, popup.otherElements] {
                let hit = query.matching(predicate).firstMatch
                if hit.exists && hit.isHittable { return hit }
            }
            popup.swipeUp()
            sleep(1)
        }
        return nil
    }

    // MARK: The pictures, in the order a shopper meets them (the test names sort that way)

    /// The app's guide is under About ("Use Measured Size in Safari"); the Shop tab's
    /// banner offers "Safari settings" (iOS 26.2 and later), which opens Settings.
    func test1SafariSettingsButton() {
        let ours = XCUIApplication()
        ours.launchArguments = ["-tab", "about"]
        ours.launch()
        let guide = ours.buttons["aboutSafariGuide"]
        _ = guide.waitForExistence(timeout: 30)
        keep("a01-about", ours, marks: [guide])
        ours.terminate()
        ours.launchArguments = ["-tab", "shop", "-shopFixture", "amazon-B00DS4V7HU", "-shopFlagged", "-shopExtensionState", "off"]
        ours.launch()
        let banner = ours.descendants(matching: .any)["shopBanner"]
        _ = banner.waitForExistence(timeout: 30)
        let button = banner.buttons["Safari settings"]
        keep("a02-safari-settings-button", ours, marks: [button])
        guard button.exists else { return }
        button.tap()
        sleep(4)
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        keep("a03-opened", settings, marks: [settings.cells.matching(NSPredicate(format: "label BEGINSWITH 'Measured Size'")).firstMatch])
        ours.terminate()
    }

    /// iOS 18 to 26.1: Settings > Apps > Safari > Extensions > Measured Size, and the switch.
    func test2SettingsPath() {
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        settings.launch()
        sleep(2)
        keep("s01-settings", settings)
        guard step(settings, "Apps", "s02-settings-apps") else { return }
        keep("s03-apps", settings)
        guard step(settings, "Safari", "s04-apps-safari") else { return }
        keep("s05-safari", settings)
        guard step(settings, "Extensions", "s06-safari-extensions") else { return }
        guard step(settings, "Measured Size", "s07-extensions") else { return }
        let toggle = settings.switches["Allow Extension"].exists ? settings.switches["Allow Extension"] : settings.switches.firstMatch
        keep("s08-measured-size", settings, marks: [toggle])
        if toggle.exists && (toggle.value as? String) != "1" {
            toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
            sleep(2)
        }
        keep("s09-allowed", settings, marks: [toggle])
    }

    /// The two stores that need Measured Size before the page opens. Phase 421:
    /// target.com allowed here, gap.com left at Ask, so Safari's own question is
    /// photographed on a gap.com store (test7).
    func test3StorePermissions() {
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        guard openSettingsAtMeasuredSize(settings) else { keep("p00-not-reached", settings); return }
        let gap = find(settings, "gap.com", swipes: 4)
        keep("p01-permissions", settings, marks: gap.map { [$0] } ?? [])
        guard step(settings, "target.com", "p04-target") else { return }
        let allow = settings.cells.matching(NSPredicate(format: "label == 'Allow'")).firstMatch
        keep("p05-target-options", settings, marks: [allow])
        if allow.exists { allow.tap(); sleep(1) }
        let back = settings.navigationBars.buttons.firstMatch
        keep("p06-target-allowed", settings, marks: [back])
        back.tap()
        sleep(1)
        keep("p07-after", settings)
    }

    /// Safari on a bra listing: the menu, Measured Size, the popup's first-open
    /// form ("How do I measure?"), a demo body, the card, More, "Show me on the
    /// page", the size pill and the card it opens, and the card in dark mode.
    func test4SafariOnAListing() {
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        sleep(2)
        dismissSafariCards(safari)
        XCUIDevice.shared.system.open(URL(string: Self.listing)!)
        sleep(14)
        dismissSafariCards(safari)
        keep("b01-listing", safari)
        // The pill shows on Target's bra pages before anything is saved.
        let firstPill = pill(safari)
        if firstPill.waitForExistence(timeout: 10) {
            keep("b01b-pill-first", safari, marks: [firstPill])
        }
        guard openFromMenu(safari, keepAs: "b02-menu") else { return }
        // target.com was allowed in Settings (test3), so no question here.
        let always = safari.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Always Allow'")).firstMatch
        if always.exists {
            keep("b04-asked-target", safari, marks: [always])
            always.tap()
            sleep(2)
            let thisSite = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'This Website'")).firstMatch
            if thisSite.exists { thisSite.tap() }
            sleep(4)
        }
        let popup = card(safari)
        _ = popup.waitForExistence(timeout: 15)
        sleep(2)
        // Phase 431 (Dan): the form photographed once it is there, its two fields, up to 15 s more.
        let formDeadline = Date().addingTimeInterval(15)
        while popup.exists && popup.textFields.count < 2 && Date() < formDeadline { sleep(1) }
        let howToMeasure = popup.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'How do I measure'")).firstMatch
        keep("b06-popup-form", safari, marks: [howToMeasure])
        guard popup.exists, popup.textFields.count >= 2 else { keep("b06-no-form", safari); return }
        // "How do I measure?" open: the drawings.
        if howToMeasure.exists && howToMeasure.isHittable {
            howToMeasure.tap()
            sleep(2)
            keep("b06b-how-to-measure", safari, marks: [howToMeasure])
            howToMeasure.tap()
            sleep(1)
        }
        let underbust = popup.textFields.element(boundBy: 0)
        let bust = popup.textFields.element(boundBy: 1)
        keep("b07-underbust", safari, marks: [underbust, bust])
        // Phase 411: typed once each field has keyboard focus (WebFieldTyping.swift).
        underbust.tapAndType("32", in: safari)
        bust.tapAndType("38", in: safari)
        keep("b07b-typed-keyboard", safari, marks: [underbust, bust])
        let save = popup.buttons["Save measurements"]
        keep("b08-typed", safari, marks: [save])
        if save.exists { press(save); sleep(2) }
        keep("b09-saved", safari)
        sleep(8)
        keep("b10-card", safari)
        // Her rating's meaning: the badge opens the legend.
        let badge = popup.buttons.matching(NSPredicate(format: "label CONTAINS 'Match' OR label CONTAINS 'Limited'")).firstMatch
        if badge.exists && badge.isHittable {
            badge.tap()
            sleep(1)
            keep("b11-legend", safari, marks: [badge])
            badge.tap()
            sleep(1)
        }
        // More: See nearby sizes, Choose a different size, Edit measurements, the size pill's switch, Report.
        if let more = inCard(safari, "More") {
            keep("b12-more-closed", safari, marks: [more])
            more.tap()
            sleep(2)
            keep("b13-more-open", safari, marks: [more])
            if let pillRow = inCard(safari, "Size pill on bra listings") {
                keep("b14-pill-setting", safari, marks: [pillRow])
            }
            if let report = inCard(safari, "Report a wrong size") {
                report.tap()
                sleep(1)
                keep("b15-report", safari, marks: [report])
            }
        }
        closeCard(safari)
        // "Show me on the page": her size outlined on Target's page for a few seconds.
        if openFromMenu(safari) {
            sleep(6)
            if let show = inCard(safari, "Show me on the page") {
                keep("b16-show-me", safari, marks: [show])
                show.tap()
                usleep(900_000)
                keep("b17-outlined", safari)
                sleep(2)
                keep("b17b-outlined-later", safari)
            } else {
                keep("b16-no-show-me", safari)
                closeCard(safari)
            }
        }
        // The size pill, and the card it opens (Phase 420: Safari's own card).
        if card(safari).exists { closeCard(safari) }
        let button = pill(safari)
        for _ in 0..<4 where !(button.exists && button.isHittable) {
            safari.webViews.firstMatch.swipeUp()
            sleep(2)
        }
        if button.exists {
            keep("b18-pill", safari, marks: [button])
            press(button)
            _ = card(safari).waitForExistence(timeout: 10)
            sleep(6)
            keep("b19-pill-card", safari)
            closeCard(safari)
        } else {
            keep("b18-no-pill", safari)
        }
        // Dark mode: the card follows the phone's appearance.
        XCUIDevice.shared.appearance = .dark
        sleep(3)
        if openFromMenu(safari) {
            sleep(6)
            keep("b20-card-dark", safari)
            closeCard(safari)
        }
        XCUIDevice.shared.appearance = .light
        sleep(2)
    }

    /// The Shop tab: the tab, a store, the size bar, the card, Stores, the banner
    /// and Open in Safari. Phase 412: the Shop home, and the size bar ("Find my
    /// size", then her size); the card opens from the bar. Phase 415: the tab bar
    /// is Home, Shop, My sizes, About; the Shop home is photographed without the
    /// first-time hint; the bar holds at "Find my size" for h03 (-shopHoldRead).
    /// Phase 421: the iPad's tabs found as ShopUITests finds them; Stores; the
    /// Safari card; "Show me on the page" in the Shop tab's card.
    func test5ShopTab() {
        let ours = XCUIApplication()
        ours.launchArguments = ["-tab", "about"]
        ours.launch()
        sleep(3)
        keep("h01-tab", ours, marks: tab(ours, "Shop").map { [$0] } ?? [])
        ours.terminate()
        ours.launchArguments = ["-tab", "shop", "-shopOffline"]
        ours.launch()
        _ = element(ours, "shopHome").waitForExistence(timeout: 20)
        sleep(1)
        keep("h02-start", ours, marks: [ours.buttons["shopStore-Amazon"], ours.buttons["shopFindYourStore"]])
        ours.terminate()
        // The Shop home's optional card, when Safari's extension is off.
        ours.launchArguments = ["-tab", "shop", "-shopOffline", "-shopExtensionState", "off"]
        ours.launch()
        let safariCard = element(ours, "shopSafariCard")
        _ = safariCard.waitForExistence(timeout: 20)
        sleep(1)
        keep("h02b-safari-card", ours, marks: [ours.buttons["shopSafariCardHow"], ours.buttons["shopSafariCardClose"]])
        ours.terminate()
        ours.launchArguments = ["-tab", "shop", "-shopFixture", "amazon-B00DS4V7HU", "-shopBody", "32/38", "-shopHoldRead"]
        ours.launch()
        let bar = element(ours, "shopSizeBar")
        _ = waitFor(bar, "label == 'Find my size'", timeout: 40)
        keep("h03-page", ours, marks: [bar])
        keep("h03c-stores", ours, marks: [ours.buttons["shopStores"]])
        bar.tap()
        _ = waitFor(bar, "label CONTAINS '32DDD'", timeout: 45)
        keep("h03b-bar", ours, marks: [bar])
        bar.tap()
        _ = ours.buttons["shopCardDone"].waitForExistence(timeout: 10)
        sleep(2)
        keep("h04-card", ours, marks: [ours.buttons["shopCardDone"]])
        if ours.buttons["shopCardDone"].exists { ours.buttons["shopCardDone"].tap(); sleep(1) }
        keep("h05-open-in-safari", ours, marks: [ours.buttons["shopOpenInSafari"]])
        ours.terminate()
        ours.launchArguments = ["-tab", "shop", "-shopFixture", "amazon-B00DS4V7HU", "-shopFlagged", "-shopExtensionState", "on"]
        ours.launch()
        let banner = element(ours, "shopBanner")
        _ = banner.waitForExistence(timeout: 30)
        _ = element(ours, "shopSizeBar").waitForExistence(timeout: 30)
        keep("h06-banner", ours, marks: [banner.buttons["Open in Safari"]])
        ours.terminate()
        // "Show me on the page" in the Shop tab's card (ShopUITests' Macy's page, 34/41: 36E is one button there).
        ours.launchArguments = ["-tab", "shop", "-shopFixture", "macys-12672574", "-shopBody", "34/41"]
        ours.launch()
        let macysBar = element(ours, "shopSizeBar")
        _ = waitFor(macysBar, "label CONTAINS '36E'", timeout: 60)
        keep("h07-macys-bar", ours, marks: [macysBar])
        macysBar.tap()
        let show = ours.webViews.buttons["Show me on the page"]
        _ = show.waitForExistence(timeout: 20)
        sleep(1)
        keep("h08-show-me", ours, marks: [show])
        if show.exists {
            show.tap()
            usleep(900_000)
            keep("h09-outlined", ours)
        }
        ours.terminate()
    }

    /// The app the first time: the welcome, her two measurements, Home, the Shop
    /// hint; then Home and My sizes with her size saved, and Home in dark mode.
    func test6AppFirstTime() {
        let ours = XCUIApplication()
        ours.launchArguments = ["-firstRun", "-shopOffline"]
        ours.launch()
        let welcome = element(ours, "welcome")
        _ = welcome.waitForExistence(timeout: 30)
        sleep(1)
        let underbust = ours.textFields["mySizesUnderbust"]
        let bust = ours.textFields["mySizesBust"]
        keep("w01-welcome", ours, marks: [underbust, bust])
        keep("w01b-how-to-measure", ours, marks: [ours.buttons["measureHowTo"]])
        if underbust.exists {
            underbust.tap()
            underbust.typeText("32")
            bust.tap()
            bust.typeText("38")
        }
        let seeMySize = ours.buttons["mySizesSave"].firstMatch
        keep("w02-typed", ours, marks: [seeMySize])
        if seeMySize.exists { seeMySize.tap() }
        // Phase 460: the optional step after her measurements, skipped.
        let skip = ours.buttons["wearNowSkip"]
        if skip.waitForExistence(timeout: 30) { skip.tap() }
        let size = ours.staticTexts["homeYourSize"]
        _ = size.waitForExistence(timeout: 60)
        sleep(1)
        keep("w03-home", ours, marks: [ours.buttons["homeStartShopping"]])
        keep("w03b-home-update", ours, marks: [ours.buttons["homeUpdate"]])
        if ours.buttons["homeStartShopping"].exists { ours.buttons["homeStartShopping"].tap() }
        let hint = element(ours, "hintShop")
        _ = hint.waitForExistence(timeout: 15)
        sleep(1)
        keep("w04-shop-hint", ours, marks: [ours.buttons["hintGotIt"].firstMatch])
        ours.terminate()
        // My sizes: her size at each brand, and a brand's why.
        ours.launchArguments = ["-tab", "home", "-myBody", "32/38", "-shopOffline"]
        ours.launch()
        _ = ours.staticTexts["homeYourSize"].waitForExistence(timeout: 60)
        sleep(1)
        keep("m01-home", ours, marks: tab(ours, "My sizes").map { [$0] } ?? [])
        if let mySizes = tab(ours, "My sizes") { mySizes.tap() }
        sleep(4)
        keep("m02-list", ours, marks: [ours.searchFields.firstMatch])
        let search = ours.searchFields.firstMatch
        if search.exists {
            search.tap()
            search.typeText("Wacoal")
            sleep(2)
            let row = ours.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesRow-'")).firstMatch
            keep("m03-search", ours, marks: [row])
            if row.exists {
                row.tap()
                sleep(2)
                keep("m04-brand", ours)
            }
        }
        ours.terminate()
        // Dark mode: the app follows the phone's appearance.
        ours.launchArguments = ["-tab", "home", "-myBody", "32/38", "-shopOffline", "-appearance", "dark"]
        ours.launch()
        _ = ours.staticTexts["homeYourSize"].waitForExistence(timeout: 60)
        sleep(1)
        keep("d01-home-dark", ours)
        ours.terminate()
    }

    /// Safari's own question, on a gap.com store left at Ask in Settings (test3):
    /// "Always Allow…", then "Always Allow on This Website", then the card there.
    func test7SafariAsksOnAGapStore() {
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        sleep(2)
        dismissSafariCards(safari)
        XCUIDevice.shared.system.open(URL(string: Self.gapListing)!)
        sleep(14)
        dismissSafariCards(safari)
        keep("q01-gap-listing", safari)
        guard openFromMenu(safari, keepAs: "q02-menu") else { return }
        let always = safari.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Always Allow'")).firstMatch
        _ = always.waitForExistence(timeout: 10)
        keep("q03-asked", safari, marks: [always])
        guard always.exists else { return }
        always.tap()
        sleep(2)
        let thisSite = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'This Website'")).firstMatch
        keep("q04-asked-again", safari, marks: [thisSite])
        if thisSite.exists { thisSite.tap() }
        sleep(10)
        keep("q05-card", safari)
        closeCard(safari)
    }
}
