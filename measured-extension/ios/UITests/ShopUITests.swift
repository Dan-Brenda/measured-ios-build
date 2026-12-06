// Phase 400: the Shop tab, driven in the simulator on iPhone and on iPad
// (.github/workflows/ios.yml). Nothing here loads a live store: the card test
// loads a saved store page (a retailer benchmark snapshot, every network load
// blocked) and checks the card the Shop tab shows is the card the extension
// showed for the same page and body, as the benchmark recorded it
// (ShopFixtureExpected.json; ios/ios.test.js keeps it equal to that file).
// Each test keeps screenshots, named for the device, for the listing.
//
// Phase 412: the Shop tab is the heart of the app. Its home has the stores as
// a searchable grid with her favourites and recent stores first, and an
// optional card for the Safari extension; on a listing, the size bar shows her
// size from the extension's card, and opens the card. A test that opens a
// store from the home runs with every network load blocked (-shopOffline), so
// no test reaches a live store.
//
// Phase 415 (Dan's decisions, 2026-10-10): the welcome the first time, Home
// first, the hints shown once, the bar reading each page as it loads, the tab
// bar stepping aside inside a store with Stores always at the top left, the
// browser's own controls clear of everything, and a store's pop-up (a saved
// page's survey, -shopPopup) always closable with the app's buttons answering.

import XCTest

final class ShopUITests: XCTestCase {
    static let fixture = "amazon-B00DS4V7HU"
    /// Phase 418: a saved Macy's listing whose sizes are buttons, where "Show me on the
    /// page" finds her size as exactly one option (the retailer benchmark records it offered
    /// there at 34"/41", the card's 36E, her sister size).
    static let showFixture = "macys-12672574"
    static let stores = ["Amazon", "Walmart", "Target", "Macy's", "Nordstrom", "Kohl's", "JCPenney"]
    /// ShopBanner in ios/App/ShopStores.swift (ios/ios.test.js checks they match).
    static let banners = [
        "on": "This store works best in Safari with Measured Size.",
        "off": "This store works best in Safari with Measured Size. Turn it on first in Settings, Apps, Safari, Extensions.",
        "unknown": "This store works best in Safari with Measured Size. If it isn't on yet, set it up first.",
    ]
    static let places = #"{"favourites":["target"],"recent":["walmart"],"welcomed":true}"#

    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String] = [], tab: String? = "shop") -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = (tab.map { ["-tab", $0] } ?? []) + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-\(name)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    private func wait(_ element: XCUIElement, _ format: String, _ args: CVarArg..., timeout: TimeInterval) -> Bool {
        let done = XCTNSPredicateExpectation(predicate: NSPredicate(format: format, argumentArray: args), object: element)
        return XCTWaiter().wait(for: [done], timeout: timeout) == .completed
    }

    /// Phase 465 (the 1.0.6 release build's runs 103 and 104): waits until the query matches nothing, by counting its
    /// matches in one pass over the tree every half second. Asked as `exists == false` of a first match, XCTest looked
    /// for it element by element (run 103: 287 lookups on the Shop home), and one such check took up to 9.2 s in runs
    /// 103 and 104 on both simulators (a count, at most 0.82 s), so a 10 s wait got one check and timed out though the
    /// element had gone; the same claim and timeout, asked so it can be answered. Every wait for something to go uses it.
    private func gone(_ query: XCUIElementQuery, timeout: TimeInterval) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if query.count == 0 { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < deadline
        return query.count == 0
    }

    /// Nothing on screen carries the identifier, within the timeout.
    private func gone(_ app: XCUIApplication, _ id: String, timeout: TimeInterval) -> Bool {
        gone(app.descendants(matching: .any).matching(identifier: id), timeout: timeout)
    }

    /// Phase 465 (before the 1.0.6 release build's run 105): waits until the query matches something, counted in one
    /// pass every half second, as gone() waits for nothing. While the slow test page loaded, one check that the loading
    /// bar existed took 3.8 s of its 5 s wait (run 103) and one of the probe's label 5.2 s of 10; a count, at most 0.82 s.
    private func appears(_ query: XCUIElementQuery, timeout: TimeInterval) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if query.count > 0 { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < deadline
        return query.count > 0
    }

    /// Phase 465: true when the query matched nothing, counted every half second, for the whole of `duration`. As one
    /// `label == ...` check, the bar's 7 s was looked at once (runs 102 to 104: that one check took 8 to 9 s).
    private func neverShows(_ query: XCUIElementQuery, for duration: TimeInterval) -> Bool {
        let end = Date().addingTimeInterval(duration)
        repeat {
            if query.count > 0 { return false }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < end
        return query.count == 0
    }

    /// The element with the identifier, where its label matches `format`.
    private func whereLabel(_ app: XCUIApplication, _ id: String, _ format: String, _ args: CVarArg...) -> XCUIElementQuery {
        app.descendants(matching: .any).matching(identifier: id).matching(NSPredicate(format: format, argumentArray: args))
    }

    /// Phase 502: what src/storeDirectory.js says (ios/scripts/shop-directory-expected.js writes it; ios/ios.test.js keeps it current).
    private func directory() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "ShopDirectoryExpected", withExtension: "json"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    /// Phase 502 (run 3, Dan's decision): "Find your store", the app's own bar along the bottom of the Shop home, found by
    /// its identifier, as every button here is (`app.buttons["shopStores"]`).
    private func findYourStore(_ app: XCUIApplication) -> XCUIElement {
        app.buttons["shopFindYourStore"]
    }

    /// The search's own field, found by its identifier, as the welcome test finds its fields (`app.textFields["mySizesUnderbust"]`).
    private func searchField(_ app: XCUIApplication) -> XCUIElement {
        app.textFields["shopSearchField"]
    }

    /// Opens the search from the bar, and taps its field (focused as the search opens; tapped so typing never races it).
    @discardableResult
    private func openSearch(_ app: XCUIApplication) -> XCUIElement {
        let bar = findYourStore(app)
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "Find your store")
        bar.tap()
        let field = searchField(app)
        XCTAssertTrue(field.waitForExistence(timeout: 10), "the search opened, with its field")
        field.tap()
        return field
    }

    /// The top of the tab bar along the bottom (the iPhone); where the tabs float at the top (the iPad), the window's bottom.
    private func tabBarTop(_ app: XCUIApplication) -> CGFloat {
        let bar = app.tabBars.firstMatch
        let window = app.windows.firstMatch.frame
        return bar.exists && bar.frame.minY > window.midY ? bar.frame.minY : window.maxY
    }

    /// Empties the search's field with its own clear button, then taps the field again.
    private func clear(_ app: XCUIApplication, _ field: XCUIElement) {
        let button = app.buttons["shopSearchClear"]
        XCTAssertTrue(button.waitForExistence(timeout: 5), "the search's clear button")
        button.tap()
        field.tap()
    }

    /// Before the final 1.1.0 build (PRE_FINAL_BUILD.md, Part 1; Phase 534): in builds 135, 136 and 139, always on the iPhone
    /// and soon after a store's page opened, a Stores tap inside the button (no pressed state) left the app on the page
    /// (build 139, ShopUITests.testSearchTheStores: 30 s); in build 136 one more tap brought the stores list in 1.2 s. Dan
    /// checked by hand: the app goes back. So a Stores tap here waits until Stores can be tapped, then waits 15 s for what
    /// the test expects next; if it hasn't shown, Stores is tapped again (up to twice, each its own step in the results)
    /// and waited for as long as a slow screen, then asserted. What each test checks afterwards is unchanged.
    private func backToStores(_ app: XCUIApplication, until shown: XCUIElement, _ message: String) {
        let stores = app.buttons["shopStores"]
        XCTAssertTrue(stores.waitForExistence(timeout: 15), "Stores, at the top left")
        let tappable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: stores)
        _ = XCTWaiter().wait(for: [tappable], timeout: 10)
        stores.tap()
        var again = 0
        while !shown.waitForExistence(timeout: 15) && again < 2 {
            again += 1
            XCTContext.runActivity(named: "What Stores opens hadn't shown; Stores tapped again (\(again))") { _ in
                if stores.exists && stores.isHittable { stores.tap() }
            }
        }
        XCTAssertTrue(shown.waitForExistence(timeout: Self.slowWait), message)
    }

    private func expected() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "ShopFixtureExpected", withExtension: "json"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    /// The app's tabs, as shown left to right. On iPhone they are a tab bar; on
    /// the iOS 26 iPad they float at the top and XCUITest finds no tab bar there
    /// (their items are cells), so they are found by name, in the row the Home
    /// tab is in, by where they sit.
    /// Phase 469: Saved tells a screen reader its count ("Saved bras, 3"), so it is found by that too. Phase 520 (the 1.1.0
    /// audit, F6.8; RULEBOOK words N3): with the flag on, as the app ships since the flip, "Saved, 3".
    private static let tabNames = ["Home", "Shop", "Saved", "My sizes", "Calculator", "About", "Set up"]
    /// Phase 522 (the 1.1.0 TestFlight run #135): the suite's long wait for a slow screen (Home's size, My sizes' sizes).
    private static let slowWait: TimeInterval = 60

    private func tabRow(_ app: XCUIApplication) -> [(name: String, item: XCUIElement)] {
        let found = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@ OR label BEGINSWITH 'Saved bras, ' OR label BEGINSWITH 'Saved, '", Self.tabNames)).allElementsBoundByIndex
            .filter { $0.exists && $0.isHittable }
            .map { (name: $0.label.hasPrefix("Saved bras, ") || $0.label.hasPrefix("Saved, ") ? "Saved" : $0.label, item: $0, frame: $0.frame) }
        guard let anchor = found.first(where: { $0.name == "Home" }) ?? found.first(where: { $0.name == "My sizes" }) else { return [] }
        var row: [(name: String, item: XCUIElement)] = []
        for entry in found.filter({ abs($0.frame.midY - anchor.frame.midY) < 30 }).sorted(by: { $0.frame.minX < $1.frame.minX }) {
            // The iPad's floating tabs name each tab twice (the item and its view), in the same place.
            if row.contains(where: { $0.name == entry.name }) { continue }
            row.append((name: entry.name, item: entry.item))
        }
        return row
    }

    private func tab(_ app: XCUIApplication, _ name: String) -> XCUIElement? {
        tabRow(app).first(where: { $0.name == name })?.item
    }

    /// The bar's words for a body: each of the card's fields it shows (ShopFixtureExpected.json "bars").
    private func barWords(_ want: [String: Any], _ body: String) throws -> [String] {
        let bars = try XCTUnwrap(want["bars"] as? [String: [String: Any]])
        let bar = try XCTUnwrap(bars[body])
        return ["size", "badge", "reason", "stock"].compactMap { bar[$0] as? String }.filter { !$0.isEmpty }
    }

    /// The bar, once it shows an answer, and that answer's words, all in the one reading of the bar that first showed it.
    /// Phase 465 (the 1.0.6 release build's run 104, testBarIsReadAgainWhenThePageChangesInPlace on the iPhone): the
    /// words were read from the bar one at a time once the first showed, about a second a reading there, and the saved
    /// page changed in place between them (-shopChangeInPlace changes it 2 s after the bar's first reading), so the bar
    /// had started over ("Finding your size"). The same words, the same answer, read once.
    private func waitForAnswer(_ app: XCUIApplication, _ words: [String], _ what: String) -> XCUIElement {
        let bar = element(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "the size bar is there (\(what))")
        let first = words.first ?? ""
        // Phase 537 (the public copy's slower Macs; run 47172498613's pre-run review): waited for twice as long.
        let shown = reading(bar, timeout: 120) { $0.contains(first) }
        XCTAssertNotNil(shown, "the bar shows \(first) (\(what)): \(bar.label)")
        for word in words {
            XCTAssertTrue((shown ?? "").contains(word), "the bar says \"\(word)\" (\(what)): \(shown ?? "")")
        }
        return bar
    }

    /// Phase 465 (before the 1.0.6 release build's run 105): waits until the element's label passes `test`, and returns
    /// that label, the one reading that passed (nil if none did in time), so what follows checks what the wait saw and
    /// never a later reading of an element that changes (the bar, the card's probe).
    private func reading(_ element: XCUIElement, timeout: TimeInterval, _ test: @escaping (String) -> Bool) -> String? {
        var shown: String?
        let seen = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let element = object as? XCUIElement, element.exists else { return false }
            let label = element.label
            guard test(label) else { return false }
            shown = label
            return true
        }, object: element)
        return XCTWaiter().wait(for: [seen], timeout: timeout) == .completed ? shown : nil
    }

    /// The card the bar was read from, in full: the probe's one reading that showed it settled.
    private func settledCard(_ app: XCUIApplication, _ what: String) throws -> [String: Any] {
        let probe = element(app, "shopCardProbe")
        // Phase 537 (the public copy's slower Macs; run 47172498613's pre-run review): waited for twice as long.
        let shown = reading(probe, timeout: 90) { $0.hasPrefix("settled:") }
        XCTAssertNotNil(shown, "the card settled\(what): \(probe.label.prefix(200))")
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data((shown ?? "").dropFirst("settled:".count).utf8)) as? [String: Any])
    }

    // MARK: The welcome, Home and the hints (Phase 415)

    /// A fresh install: the welcome, her two measurements, then Home with her size.
    func testFirstRunWelcomesAndLandsOnHome() throws {
        let app = launch(["-firstRun", "-shopOffline"], tab: nil)
        XCTAssertTrue(element(app, "welcome").waitForExistence(timeout: 30), "the welcome, first")
        XCTAssertTrue(app.descendants(matching: .any)["Measured Size"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["Find your fit, wherever you shop."].exists, "the slogan")
        XCTAssertTrue(app.buttons["measureHowTo"].exists, "How do I measure?")
        XCTAssertTrue(element(app, "hintMeasure").exists, "the hint: Need help? Follow our guide.")
        // Phase 502 (RULEBOOK 497.6): where it works, from the data.
        XCTAssertEqual(element(app, "welcomeWorksAt").label, try directory()["welcome"] as? String, "the welcome's line")
        keep(app, "welcome")
        let underbust = app.textFields["mySizesUnderbust"]
        underbust.tap()
        underbust.typeText("32")
        app.textFields["mySizesBust"].tap()
        app.textFields["mySizesBust"].typeText("38")
        let seeMySize = app.buttons["mySizesSave"].firstMatch
        assertClearOfKeyboard(app, seeMySize, "the welcome's See my size")
        keep(app, "welcome-typed")
        seeMySize.tap()
        // Phase 460: then the optional step, the size she wears now; "Skip" finishes setup.
        let skip = app.buttons["wearNowSkip"]
        XCTAssertTrue(skip.waitForExistence(timeout: 30), "the size she wears now, optional")
        skip.tap()
        let size = app.staticTexts["homeYourSize"]
        XCTAssertTrue(size.waitForExistence(timeout: 60), "Home, with her size")
        // Phase 520 (F10.1): Home as 1.1.0 ships it, the flag on: "Your Measured Size" (RULEBOOK 512.1).
        XCTAssertEqual(size.label, "Your Measured Size, 32DDD")
        XCTAssertFalse(element(app, "welcome").exists, "the welcome is gone")
        XCTAssertEqual(tabRow(app).map { $0.name }, ["Home", "Shop", "Saved", "My sizes", "About"], "Home first; the calculator folded into Update measurements; Saved after Shop")
        XCTAssertTrue(app.buttons["homeStartShopping"].exists, "Shop online")
        XCTAssertTrue(app.buttons["homeUpdate"].exists, "Update measurements")
        keep(app, "home-first-run")
        app.buttons["homeStartShopping"].tap()
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 15), "Shop online opens the stores")
        XCTAssertTrue(element(app, "hintShop").exists, "the Shop hint, the first time")
        // Phase 502: the band names Dan's seven (the A to Z list holds every store).
        let band = try XCTUnwrap(try directory()["band"] as? [String: Any])
        XCTAssertEqual(element(app, "shopBand").label, band["label"] as? String, "Where it works, at the top")
        keep(app, "shop-first-time")
        app.buttons["hintGotIt"].firstMatch.tap()
        XCTAssertTrue(gone(app, "hintShop", timeout: 10), "Got it closes the hint")
        tab(app, "Home")?.tap()
        tab(app, "Shop")?.tap()
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 10))
        XCTAssertFalse(element(app, "hintShop").exists, "the hint shows once")
    }

    /// "Not now": Home asks for her measurements instead.
    func testWelcomeCanWait() {
        let app = launch(["-firstRun", "-shopOffline"], tab: nil)
        XCTAssertTrue(element(app, "welcome").waitForExistence(timeout: 30))
        app.buttons["welcomeNotNow"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["Add your measurements to see your size"].waitForExistence(timeout: 15), "Home asks, without pressing")
        XCTAssertFalse(element(app, "welcome").exists)
        keep(app, "home-not-now")
    }

    /// Home: her size and measurements, Update measurements, Start shopping, and her stores a tap away.
    func testHomeShowsHerSizeAndStores() {
        let app = launch(["-myBody", "32/38", "-shopOffline", "-shopPlaces", Self.places], tab: "home")
        let size = app.staticTexts["homeYourSize"]
        XCTAssertTrue(size.waitForExistence(timeout: 60))
        // Phase 520 (F10.1): Home as 1.1.0 ships it, the flag on: "Your Measured Size", her measurements behind "Your
        // measurements ›" (RULEBOOK 512.1, 512.11), where the flag-off Home printed them under her size.
        XCTAssertEqual(size.label, "Your Measured Size, 32DDD")
        XCTAssertEqual(app.buttons["homeUpdate"].label, "Your measurements")
        keep(app, "home")
        app.buttons["homeUpdate"].tap()
        XCTAssertTrue(app.textFields["mySizesUnderbust"].waitForExistence(timeout: 15), "Update measurements")
        XCTAssertTrue(app.buttons["measureHowTo"].exists)
        // Phase 520 (full run 3, 45703856001): the link follows the waist and hips group, so on the iPad's form sheet, in
        // the screen's middle, it starts below the sheet's bottom; the form is swiped up to it, on its own scroll view. A
        // swipe down pulled the sheet closed (the run's recording: back on Home, the link gone).
        let form = app.scrollViews.containing(.textField, identifier: "mySizesUnderbust").firstMatch
        var moves = 0
        while !app.buttons["measureHowTo"].isHittable && moves < 4 { form.swipeUp(); moves += 1 }
        app.buttons["measureHowTo"].tap()
        XCTAssertTrue(element(app, "measureGuide").waitForExistence(timeout: 10), "the measuring guide")
        keep(app, "measure-guide")
        app.buttons["measureGuideDone"].tap()
        app.buttons["Cancel"].firstMatch.tap()
        // Phase 502: her stores, the shelf: Target a favorite card, Walmart in "Recent:".
        let favourite = element(app, "homeFavourites").buttons["homeStore-target"]
        var tries = 0
        while !(favourite.exists && favourite.isHittable) && tries < 6 { app.swipeUp(); tries += 1 }
        XCTAssertTrue(favourite.exists, "her favourite store")
        XCTAssertTrue(element(app, "homeRecent").buttons["homeStore-walmart"].exists, "her recent store")
        favourite.tap()
        let title = app.buttons["shopPageTitle"]
        XCTAssertTrue(wait(title, "label CONTAINS %@", "target.com", timeout: 15), "a store on Home opens in Shop: \(title.label)")
    }

    // MARK: The Shop home

    /// The optional card for the Safari extension: its steps, and closed for good.
    func testSafariCardIsOptional() throws {
        let app = launch(["-shopExtensionState", "off"])
        let card = element(app, "shopSafariCard")
        XCTAssertTrue(card.waitForExistence(timeout: 30), "the Shop home offers Safari")
        XCTAssertTrue(app.descendants(matching: .any)["Also use Measured Size in Safari"].exists)
        keep(app, "shop-safari-card")
        app.buttons["shopSafariCardHow"].tap()
        XCTAssertTrue(app.staticTexts["Set up the Safari extension"].waitForExistence(timeout: 15), "Show me how opens the steps")
        app.buttons["shopGuideDone"].tap()
        XCTAssertTrue(card.waitForExistence(timeout: 10))
        app.buttons["shopSafariCardClose"].tap()
        XCTAssertTrue(gone(app, "shopSafariCard", timeout: 10), "closed")
        // The steps stay under About.
        let about = try XCTUnwrap(tab(app, "About"), "the About tab, in the row of tabs")
        about.tap()
        let guide = app.buttons["aboutSafariGuide"]
        XCTAssertTrue(guide.waitForExistence(timeout: 10), "Use Measured Size in Safari, under About")
        guide.tap()
        XCTAssertTrue(app.staticTexts["Set up the Safari extension"].waitForExistence(timeout: 15))
        app.terminate()
        // With the extension switched on, the card has nothing to offer.
        let on = launch(["-shopExtensionState", "on"])
        XCTAssertTrue(element(on, "shopHome").waitForExistence(timeout: 30))
        XCTAssertFalse(element(on, "shopSafariCard").exists, "no card when the extension is on")
    }

    /// Phase 502 (RULEBOOK 497.3; Dan's decision for run 3): "Find your store", the app's own bar, along the bottom of the
    /// Shop home. Tapped, the search opens full screen, its field focused: nothing typed, the Browse tiles; typing "wal"
    /// filters at once; a store not on the list gets the no-match line; a name finding one store opens it on the keyboard's
    /// go; Cancel closes it, back to the stores, what she typed gone.
    func testSearchTheStores() {
        let app = launch(["-shopOffline"])
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30))
        let bar = findYourStore(app)
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "Find your store")
        XCTAssertTrue(bar.isHittable, "the bar can be tapped")
        XCTAssertEqual(bar.label, "Find your store")
        XCTAssertLessThanOrEqual(bar.frame.maxY, tabBarTop(app) + 0.5, "the bar sits above the tab bar: \(bar.frame)")
        if device == "iphone" {
            XCTAssertGreaterThan(bar.frame.midY, app.windows.firstMatch.frame.midY, "the bar sits in the lower half, within reach: \(bar.frame)")
        }
        keep(app, "shop-search-bar")
        bar.tap()
        let field = searchField(app)
        XCTAssertTrue(field.waitForExistence(timeout: 10), "the search opened, with its field")
        let focused = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hasKeyboardFocus == true"), object: field)
        XCTAssertEqual(XCTWaiter().wait(for: [focused], timeout: 5), .completed, "the field has the keyboard as it opens")
        let categories = element(app, "shopSearchCategories")
        XCTAssertTrue(categories.waitForExistence(timeout: 10), "nothing typed: the Browse tiles")
        XCTAssertTrue(categories.buttons["shopTile-big"].exists, "Big stores, the first of Browse")
        // Phase 520 (the pre-run review, Part 2): with the flag on, the Shopping for tiles come first, so the last of Browse
        // can start below the keyboard in the lazy grid, not yet made: scrolled to, then found.
        var swipes = 0
        while !categories.buttons["shopTile-more"].exists && swipes < 4 { categories.swipeUp(); swipes += 1 }
        XCTAssertTrue(categories.buttons["shopTile-more"].exists, "to Shops with many brands")
        keep(app, "shop-search-open")
        field.tap()
        field.typeText("wal")
        let results = element(app, "shopResults")
        XCTAssertTrue(results.waitForExistence(timeout: 10), "typing filters at once")
        XCTAssertTrue(results.buttons["shopStore-Walmart"].waitForExistence(timeout: 10), "wal: Walmart")
        XCTAssertFalse(results.buttons["shopStore-Amazon"].exists, "the other stores are filtered out")
        keep(app, "shop-search-wal")
        clear(app, field)
        field.typeText("costco")
        let none = element(app, "shopNoStore")
        XCTAssertTrue(none.waitForExistence(timeout: 10), "costco: not on the list")
        XCTAssertEqual(none.label, "Not on the list. On other stores, Measured Size reads what it can and says when it can't. Type the store's web address and tap Go.")
        clear(app, field)
        field.typeText("skims\n")
        let title = app.buttons["shopPageTitle"]
        XCTAssertTrue(wait(title, "label CONTAINS %@", "skims.com", timeout: 15), "go: the one store found opened: \(title.label)")
        XCTAssertTrue(gone(app, "shopSearch", timeout: 10), "the search closed")
        // Cancel: back to the stores, what she typed gone.
        backToStores(app, until: element(app, "shopHome"), "the stores list, after Stores")
        let again = openSearch(app)
        again.typeText("nike")
        let cancel = app.buttons["shopSearchCancel"]
        XCTAssertTrue(cancel.waitForExistence(timeout: 5), "Cancel")
        cancel.tap()
        XCTAssertTrue(gone(app, "shopSearch", timeout: 10), "Cancel closes the search")
        XCTAssertTrue(element(app, "shopBand").waitForExistence(timeout: 10), "back on the stores")
        openSearch(app)
        XCTAssertTrue(element(app, "shopSearchCategories").waitForExistence(timeout: 10), "opened again, nothing typed: what she typed went with Cancel")
    }

    /// Phase 502 (run 3; Dan, ANSWERS_502_RUN3.md): run 2's search drew under the tab bar. The bar's bottom sits above the
    /// tab bar's top, at the default text and the largest, in light and dark (the iPad's tabs float at the top).
    func testFindYourStoreSitsAboveTheTabBar() {
        let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        for (look, extra) in [("default-light", ["-appearance", "light"]), ("largest-dark", ["-appearance", "dark"] + largest)] {
            let app = launch(["-shopOffline"] + extra)
            let bar = findYourStore(app)
            XCTAssertTrue(bar.waitForExistence(timeout: 30), "Find your store (\(look))")
            XCTAssertTrue(bar.isHittable, "the bar can be tapped (\(look))")
            XCTAssertLessThanOrEqual(bar.frame.maxY, tabBarTop(app) + 0.5, "the bar's bottom above the tab bar's top (\(look)): \(bar.frame), the bar at \(tabBarTop(app))")
            XCTAssertTrue(app.windows.firstMatch.frame.contains(bar.frame), "the bar inside the window (\(look))")
            keep(app, "shop-search-bar-\(look)")
            app.terminate()
        }
    }

    /// Words that are not an address and match no store.
    func testAddressBarAsksForAnAddress() {
        let app = launch(["-shopOffline"])
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30))
        let field = openSearch(app)
        // Phase 424: a phrase no store's name or address holds ("red bra" is inside
        // "Kindred Bravely", added to the list, and a search finding one store opens it).
        field.typeText("soft bra\n")
        // Its first match: the notice shows in the search, and may show behind it too (ShopView).
        let notice = element(app, "shopNotice")
        XCTAssertTrue(notice.waitForExistence(timeout: 5))
        XCTAssertEqual(notice.label, "Type a store's address, like target.com.")
        // Phase 502: an address and the keyboard's go open it (blocked offline; its address shows).
        clear(app, field)
        field.typeText("example.com\n")
        let title = app.buttons["shopPageTitle"]
        XCTAssertTrue(wait(title, "label CONTAINS %@", "example.com", timeout: 15), "an address and go open it: \(title.label)")
    }

    /// Favourites and recent stores at the top of the home, kept on the phone (in memory in a test).
    func testFavouritesAndRecentStores() {
        let app = launch(["-shopOffline"])
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30))
        XCTAssertFalse(element(app, "shopFavourites").exists, "no favourites yet")
        XCTAssertFalse(element(app, "shopRecent").exists, "no recent stores yet")
        // Phase 502: through Big stores' list (a tile opens its list): Target starred there, then Walmart opened.
        let tile = element(app, "shopTile-big")
        XCTAssertTrue(tile.waitForExistence(timeout: 10), "the Big stores tile")
        tile.tap()
        let list = element(app, "shopTileList")
        XCTAssertTrue(list.waitForExistence(timeout: 10), "its list")
        let star = list.buttons["shopFavourite-target"]
        XCTAssertTrue(star.waitForExistence(timeout: 10))
        star.tap()
        XCTAssertTrue(wait(list.buttons["shopFavourite-target"], "label == %@", "Remove Target from favorites", timeout: 10), "Target starred")
        // Opening a store (blocked: no live store in a test) puts it among the recent ones.
        list.buttons["shopStore-Walmart"].tap()
        let title = app.buttons["shopPageTitle"]
        XCTAssertTrue(wait(title, "label CONTAINS %@", "walmart.com", timeout: 15), "Walmart opened: \(title.label)")
        app.buttons["shopStores"].tap()
        // Phase 522 (the 1.1.0 TestFlight run #135, 45798164882, the iPhone): 10.6 s after this tap, inside the Stores
        // button, the app was still on Walmart's page. The stores list (ShopHomeView, there only while it shows) is
        // waited for (15 s: a tap that was lost needs no longer); not there, Stores is tapped once more (its own step in
        // the results) and waited for again, as long as a slow screen; then the stores list is asserted, and the rest is
        // as it was.
        let home = element(app, "shopHome")
        if !home.waitForExistence(timeout: 15) {
            XCTContext.runActivity(named: "The stores list hadn't shown after Stores; tapped once more") { _ in
                let stores = app.buttons["shopStores"]
                if stores.exists && stores.isHittable { stores.tap() }
            }
        }
        XCTAssertTrue(home.waitForExistence(timeout: Self.slowWait), "the stores list, after Stores")
        let recent = element(app, "shopRecent")
        XCTAssertTrue(recent.waitForExistence(timeout: 10), "a recent row")
        XCTAssertTrue(recent.buttons["shopStore-Walmart"].exists, "Walmart in it")
        XCTAssertTrue(element(app, "shopFavourites").buttons["shopStore-Target"].exists, "Target a favourite, on the shelf")
        XCTAssertLessThan(element(app, "shopFavourites").frame.minY, recent.frame.minY, "Favorites before Recent")
        keep(app, "shop-favourites-recent")
    }

    /// The Shop tab keeps the store she was last in.
    func testOpensOnTheLastStore() {
        let app = launch(["-shopOffline", "-shopPlaces", #"{"recent":["target"],"last":"target","welcomed":true}"#])
        let title = app.buttons["shopPageTitle"]
        XCTAssertTrue(title.waitForExistence(timeout: 30))
        XCTAssertTrue(wait(title, "label CONTAINS %@", "target.com", timeout: 15), "Target opened at launch: \(title.label)")
        backToStores(app, until: element(app, "shopHome"), "the stores list, after Stores")
        XCTAssertTrue(element(app, "shopRecent").waitForExistence(timeout: 10), "and back to the home")
    }

    // MARK: Never stuck (Phase 415)

    /// Inside a store the tab bar steps aside: Stores at the top left, and back,
    /// forward, share and Open in Safari clear of everything; Stores goes back.
    func testInsideAStoreNothingCoversTheBrowsersControls() {
        let app = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38"])
        XCTAssertTrue(element(app, "shopSizeBar").waitForExistence(timeout: 30))
        XCTAssertTrue(tabRow(app).isEmpty, "no tab bar inside a store: \(tabRow(app).map { $0.name })")
        let stores = app.buttons["shopStores"]
        XCTAssertTrue(stores.isHittable, "Stores, at the top")
        XCTAssertLessThan(stores.frame.midY, app.windows.firstMatch.frame.midY, "Stores sits at the top")
        for id in ["shopShare", "shopOpenInSafari", "shopReload", "shopMore", "shopPageTitle"] {
            XCTAssertTrue(app.buttons[id].firstMatch.isHittable, "\(id) can be tapped")
        }
        if device == "iphone" {
            for id in ["shopBack", "shopForward", "shopShare", "shopOpenInSafari"] {
                let button = app.buttons[id].firstMatch
                XCTAssertGreaterThan(button.frame.minY, element(app, "shopSizeBar").frame.maxY - 1, "\(id) sits below the bar, along the bottom")
            }
        }
        keep(app, "store-controls")
        backToStores(app, until: element(app, "shopHome"), "Stores goes back to the list")
        XCTAssertEqual(tabRow(app).map { $0.name }, ["Home", "Shop", "Saved", "My sizes", "About"], "the tab bar is back on the list")
    }

    /// A store's pop-up (Victoria's Secret's survey left Caitlin stuck): the app's
    /// buttons answer over it and "No thanks" closes it; the window "Yes" opens
    /// should come up with Done and close itself (an expected failure for now,
    /// not strict: open, see the block's note).
    func testAStoresPopUpCanAlwaysBeClosed() {
        // Its first ways out, which must pass: No thanks closes it, and the app's own buttons answer over it.
        let first = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPopup"])
        let no = first.webViews.buttons["No thanks"]
        XCTAssertTrue(no.waitForExistence(timeout: 40), "the store's pop-up")
        XCTAssertTrue(first.buttons["shopStores"].isHittable, "Stores answers over the pop-up")
        XCTAssertTrue(element(first, "shopSizeBar").isHittable, "and the bar")
        keep(first, "store-popup")
        no.tap()
        XCTAssertTrue(gone(first.webViews.buttons.matching(NSPredicate(format: "label == %@", "No thanks")), timeout: 10), "No thanks closes it")
        XCTAssertTrue(first.buttons["shopStores"].isHittable)
        first.terminate()

        // "Yes" opens a window of its own. Known, open (Dan's decision at the merge,
        // 2026-10-10): in runs 38114828195, 38117668736 and 38119848811 WebKit never
        // asked the app for a window (the app's steps: "none"), even with a page's
        // script allowed to open one. It may be this saved page's own offline rules or
        // WebKit itself; unproven on a real store, Dan tests it on his iPhone in the
        // batch TestFlight build, and it blocks the 1.0.3 release. Not strict: when the
        // window does come up, the steps below must pass and nothing is reported.
        continueAfterFailure = true
        let options = XCTExpectedFailure.Options()
        options.isStrict = false
        XCTExpectFailure("A store window the page opens with window.open (WebKit never asked the app for it in the simulator; open, PHASE415_APP_EXPERIENCE_FINDINGS.md section 6.1)", options: options) {
            let app = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPopup"])
            let yes = app.webViews.buttons["Yes, take the survey"]
            XCTAssertTrue(yes.waitForExistence(timeout: 40), "the store's pop-up, again")
            yes.tap()
            // The screen just after "Yes", and what the app did with the page's request for a window.
            Thread.sleep(forTimeInterval: 2)
            keep(app, "store-popup-after-yes")
            let notes = element(app, "shopPopupProbe")
            let done = app.buttons["shopPopupDone"]
            let shown = done.waitForExistence(timeout: 15)
            let steps = XCTAttachment(string: "the window's steps: \(notes.exists ? notes.label : "no probe")")
            steps.name = "\(device)-store-popup-window-steps.txt"
            steps.lifetime = .keepAlways
            add(steps)
            XCTAssertTrue(shown, "the survey's window, over the page, with Done; the app's steps: \(notes.exists ? notes.label : "no probe")")
            guard shown else { return }
            keep(app, "store-popup-window")
            let close = app.webViews.buttons["Close survey"]
            XCTAssertTrue(close.waitForExistence(timeout: 10))
            close.tap()
            XCTAssertTrue(gone(app.buttons.matching(identifier: "shopPopupDone"), timeout: 10), "the survey's own Close closed its window")
            XCTAssertFalse(app.webViews.buttons["No thanks"].exists, "and the pop-up is gone from the page")
            XCTAssertTrue(element(app, "shopSizeBar").exists, "the store's page is still there")
        }
    }

    // MARK: The size bar on a saved bra listing

    /// The bar on a saved page, for three bodies: her size with no tap (Dan's
    /// answer 1, Phase 415), the card's size, rating, reason and stock line;
    /// tapping it shows the card itself, which is the extension's for the same
    /// page and body.
    func testSizeBarAndCardOnASavedPage() throws {
        let want = try expected()
        let cards = try XCTUnwrap(want["cards"] as? [String: [String: Any]])
        for body in cards.keys.sorted() {
            let app = launch(["-shopFixture", Self.fixture, "-shopBody", body])
            let bar = waitForAnswer(app, try barWords(want, body), "\(body), read as the page loaded")
            keep(app, "shop-bar-\(body.replacingOccurrences(of: "/", with: "-"))")
            // The card the bar was read from, in full.
            let read = try settledCard(app, " (\(body))")
            XCTAssertEqual(Self.shopperView(read), Self.normalised(try XCTUnwrap(cards[body])), "the Shop tab's card is the extension's at \(body)")
            // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
            let done = app.buttons["shopCardDone"]
            XCTAssertTrue(bar.measuredOpenCard(done), "the bar opened the card (\(body)); the bar says: \(bar.label)")
            keep(app, "shop-card-\(body.replacingOccurrences(of: "/", with: "-"))")
            // Phase 418: "Show me on the page" is in the Shop tab's card, by the extension's
            // rules (testShowMeOnThePageInTheShopCard): never on this listing, whose sizes are
            // Amazon's dropdown, not one option on the page (the benchmark's run records the
            // same). The size pill is Safari's, never drawn in the app.
            XCTAssertFalse(app.webViews.buttons["Show me on the page"].exists, "no \"Show me on the page\" where the size isn't one option on the page (\(body))")
            XCTAssertFalse(app.webViews.buttons["Measured Size: find my size"].exists, "no size pill in the app's store page (\(body))")
            // Closing the card must leave the app running, and the bar as it was.
            done.tap()
            XCTAssertTrue(gone(app.buttons.matching(identifier: "shopCardDone"), timeout: 10), "the card closed")
            _ = waitForAnswer(app, try barWords(want, body), "\(body), after the card")
            XCTAssertEqual(app.state, .runningForeground)
            app.terminate()
        }
    }

    /// Phase 444 (Dan's brief, 2026-10-18): a store that changes its page in place (Target
    /// changes colour without loading a page) is read again. The saved page's address changes
    /// as Target's does (-shopChangeInPlace); the page tells the card, the card starts over,
    /// and the bar is read from it again, never kept from the first reading.
    func testBarIsReadAgainWhenThePageChangesInPlace() throws {
        let want = try expected()
        let body = "32/38"
        let app = launch(["-shopFixture", Self.fixture, "-shopBody", body, "-shopChangeInPlace"])
        _ = waitForAnswer(app, try barWords(want, body), "\(body), read as the page loaded")
        let reads = element(app, "shopBarReadsProbe")
        XCTAssertTrue(wait(reads, "label == %@", "reads:2", timeout: 90), "the bar was read again once the page changed in place: \(reads.label)")
        _ = waitForAnswer(app, try barWords(want, body), "\(body), read again after the change")
        keep(app, "shop-bar-after-in-place-change")
        app.terminate()
    }

    /// Phase 418 (Dan's decision at the merge of Phase 415): "Show me on the page" in the
    /// Shop tab's card, with the extension's rules: offered only where her size is exactly
    /// one option on the store's page, it outlines it there and never clicks or selects it,
    /// and the card closes itself so she sees it (its sheet or popover closing).
    func testShowMeOnThePageInTheShopCard() throws {
        let app = launch(["-shopFixture", Self.showFixture, "-shopBody", "34/41"])
        let bar = waitForAnswer(app, ["36E"], "34/41 on Macy's")
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        let done = app.buttons["shopCardDone"]
        XCTAssertTrue(bar.measuredOpenCard(done), "the bar opened the card; the bar says: \(bar.label)")
        let show = app.webViews.buttons["Show me on the page"]
        XCTAssertTrue(show.waitForExistence(timeout: 20), "the card offers \"Show me on the page\": 36E is one button on Macy's page")
        keep(app, "shop-card-show-me")
        show.tap()
        XCTAssertTrue(gone(app.buttons.matching(identifier: "shopCardDone"), timeout: 10), "the card closed itself, so she sees her size outlined on the page")
        keep(app, "shop-show-me-outlined")
        XCTAssertEqual(app.state, .runningForeground)
        app.terminate()
    }

    /// The tap version still works where a page wasn't read (-shopHoldRead):
    /// "Find my size", and her size on her tap. Also the hint over the bar, the first time.
    func testFindMySizeOnATapAndItsHint() throws {
        let want = try expected()
        let body = "32/38"
        let held = launch(["-shopFixture", Self.fixture, "-shopBody", body, "-shopHoldRead"])
        let bar = element(held, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30))
        XCTAssertTrue(wait(bar, "label == %@", "Find my size", timeout: 30), "Find my size, before a read: \(bar.label)")
        XCTAssertEqual(element(held, "shopCardProbe").label, "closed", "no card opened before her tap")
        keep(held, "shop-bar-find-32-38")
        bar.tap()
        _ = waitForAnswer(held, try barWords(want, body), "on her tap")
        held.terminate()
        let first = launch(["-firstRun", "-welcomed", "-shopFixture", Self.fixture, "-shopBody", body])
        _ = waitForAnswer(first, try barWords(want, body), "the first time")
        let hint = element(first, "hintSize")
        XCTAssertTrue(hint.waitForExistence(timeout: 10), "the hint over the bar, the first time")
        keep(first, "shop-bar-hint")
        first.buttons["hintGotIt"].firstMatch.tap()
        XCTAssertTrue(gone(first, "hintSize", timeout: 10), "Got it closes it")
    }

    /// The first time: no measurements saved. The bar asks for them, one short
    /// screen takes them, and the page is read at once.
    func testFirstListingAsksForMeasurements() throws {
        let want = try expected()
        let app = launch(["-shopFixture", Self.fixture])
        let bar = element(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30))
        XCTAssertTrue(wait(bar, "label == %@", "Add your measurements to see your size", timeout: 30), bar.label)
        keep(app, "shop-bar-add-measurements")
        bar.tap()
        let underbust = app.textFields["mySizesUnderbust"]
        XCTAssertTrue(underbust.waitForExistence(timeout: 15), "the measurements screen")
        XCTAssertTrue(element(app, "measureHowTo").exists, "How do I measure?")
        underbust.tap()
        underbust.typeText("32")
        app.textFields["mySizesBust"].tap()
        app.textFields["mySizesBust"].typeText("38")
        // Phase 520 (Dan's answer 2, 2026-11-24): with the flag on, the form has its waist and hips boxes whatever screen
        // opened first; here the app opens straight at the Shop with nothing saved (full run 2, 45529937477, found them
        // missing: the form waited for My sizes' list). The button is checked with the last box, hips, focused, where the
        // form scrolls to its footer (Phase 508's rule).
        let hips = app.textFields["mySizesHips"]
        XCTAssertTrue(hips.waitForExistence(timeout: 10), "the hips box, the form's last with the flag on, opened from the Shop")
        hips.tap()
        assertClearOfKeyboard(app, app.buttons["mySizesSave"].firstMatch, "the measurements screen's Save measurements")
        keep(app, "shop-measurements")
        let save = app.buttons["mySizesSaveBar"]
        XCTAssertTrue(save.exists, "the measurements screen's Save button is there")
        save.tap()
        XCTAssertTrue(gone(app.textFields.matching(identifier: "mySizesUnderbust"), timeout: 15), "Save closed the measurements screen")
        XCTAssertEqual(app.state, .runningForeground, "the app is still open after saving")
        let words = try barWords(want, "32/38")
        let answered = waitForAnswer(app, words, "the page read after saving")
        keep(app, "shop-bar-after-measurements")
        // The card writes that she has seen its badge hint 4.5 s after it first
        // draws (popup.js applyFirstUseHintIfNeeded()). Until PR #351's fix that
        // reset the bar under her; her size must stay.
        XCTAssertTrue(neverShows(whereLabel(app, "shopSizeBar", "label == %@", "Find my size"), for: 7), "the bar still shows her size after the card's badge hint: \(answered.label)")
        XCTAssertTrue(answered.label.contains(words.first ?? ""), "the bar still shows \(words.first ?? "") after the card's badge hint: \(answered.label)")
    }

    /// The fields the comparison reads, as audits/shop-bridge-replay.js's shopperView().
    static func shopperView(_ card: [String: Any]) -> String {
        normalised(["visible": card["visible"] ?? ([] as [Any]), "crossRetailer": card["crossRetailer"] ?? NSNull(), "tip": card["tip"] ?? NSNull(), "why": card["why"] ?? ""])
    }

    static func normalised(_ view: [String: Any]) -> String {
        var out = view
        for key in ["crossRetailer", "tip"] {
            if let text = out[key] as? String, !text.isEmpty { continue }
            out[key] = NSNull()
        }
        if !(out["why"] is String) { out["why"] = "" }
        let data = (try? JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])) ?? Data()
        return String(data: data, encoding: .utf8) ?? ""
    }

    /// The banner on a store that works best in Safari, in each state iOS can report.
    func testBannerOnAStoreThatWorksBestInSafari() {
        for state in ["unknown", "on", "off"] {
            let app = launch(["-shopFixture", Self.fixture, "-shopFlagged", "-shopExtensionState", state])
            let banner = app.descendants(matching: .any)["shopBanner"]
            XCTAssertTrue(banner.waitForExistence(timeout: 30), "the banner shows (\(state))")
            let text = Self.banners[state] ?? ""
            XCTAssertTrue(banner.descendants(matching: .any)[text].exists, "the banner says: \(text)")
            switch state {
            case "on":
                XCTAssertTrue(banner.buttons["Open in Safari"].exists)
                XCTAssertFalse(banner.buttons["Set up"].exists)
            case "off":
                XCTAssertFalse(banner.buttons["Open in Safari"].exists, "off: the setup steps instead")
                XCTAssertTrue(banner.buttons["Set up"].exists)
            default:
                XCTAssertTrue(banner.buttons["Open in Safari"].exists && banner.buttons["Set up"].exists, "unknown: both")
            }
            _ = element(app, "shopSizeBar").waitForExistence(timeout: 30) // the page drawn, for the screenshot
            keep(app, "shop-banner-\(state)")
            app.terminate()
        }
    }

    /// Phase 455 (Dan, build 96, on ThirdLove: the banner couldn't be closed and sat over the store's header and
    /// search): it is a row of its own, ending where the page begins; its close button hides it and the page moves
    /// up into its space; and a store whose banner she closed (remembered, ShopPlaces) opens without it.
    func testBannerClosesAndSitsAboveThePage() {
        let app = launch(["-shopFixture", Self.fixture, "-shopFlagged", "-shopExtensionState", "on"])
        let banner = app.descendants(matching: .any)["shopBanner"]
        XCTAssertTrue(banner.waitForExistence(timeout: 30), "the banner shows")
        let page = element(app, "shopPage")
        XCTAssertTrue(page.waitForExistence(timeout: 30), "the page shows")
        XCTAssertLessThanOrEqual(banner.frame.maxY, page.frame.minY + 1, "the banner ends where the page begins: banner \(banner.frame), page \(page.frame)")
        let top = page.frame.minY
        let close = app.buttons["shopBannerClose"]
        XCTAssertTrue(close.exists && close.isHittable, "the banner has a close button")
        keep(app, "shop-banner-close")
        close.tap()
        XCTAssertTrue(gone(app, "shopBanner", timeout: 10), "the close button hides the banner")
        XCTAssertLessThan(page.frame.minY, top, "the page moves up into the banner's space")
        keep(app, "shop-banner-closed")
        app.terminate()
        let again = launch(["-shopFixture", Self.fixture, "-shopFlagged", "-shopExtensionState", "on",
                            "-shopPlaces", #"{"favourites":[],"recent":[],"welcomed":true,"bannersClosed":["www.amazon.com"]}"#])
        XCTAssertTrue(element(again, "shopSizeBar").waitForExistence(timeout: 30), "the page drawn")
        XCTAssertFalse(again.descendants(matching: .any)["shopBanner"].exists, "a store whose banner she closed opens without it")
        again.terminate()
    }

    /// Phase 411: the card in dark mode and at the largest standard Dynamic Type
    /// size, in the app's real WebKit, where the popup's text follows Dynamic Type
    /// (src/browserCompat.js applyMeasuredTextScale()) and its colours the system's
    /// dark setting. Phase 412: the bar too. Phase 415: Home and the Shop home too.
    func testCardInDarkModeAndLargerText() throws {
        let want = try expected()
        let cards = try XCTUnwrap(want["cards"] as? [String: [String: Any]])
        let body = "32/38"
        let larger = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryXXXL"]
        XCUIDevice.shared.appearance = .dark
        defer { XCUIDevice.shared.appearance = .light }
        let home = launch(["-myBody", body, "-shopOffline", "-shopPlaces", Self.places] + larger, tab: "home")
        XCTAssertTrue(home.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home, dark and larger text")
        XCTAssertTrue(home.buttons["homeStartShopping"].exists)
        keep(home, "home-dark-larger-text")
        home.buttons["homeStartShopping"].tap()
        XCTAssertTrue(element(home, "shopHome").waitForExistence(timeout: 15))
        XCTAssertTrue(findYourStore(home).isHittable, "the search, within reach at larger text")
        keep(home, "shop-home-dark-larger-text")
        home.terminate()
        let app = launch(["-shopFixture", Self.fixture, "-shopBody", body] + larger)
        let bar = waitForAnswer(app, try barWords(want, body), "dark, larger text")
        keep(app, "shop-bar-dark-larger-text-32-38")
        let read = try settledCard(app, "")
        XCTAssertEqual(Self.shopperView(read), Self.normalised(try XCTUnwrap(cards[body])), "the same card, in dark mode and larger text")
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the bar opened the card, dark and larger text; the bar says: \(bar.label)")
        keep(app, "shop-card-dark-larger-text-32-38")
        app.terminate()
    }

    /// Phase 508 (Dan's SU-2 brief, carried from Phase 503, RULEBOOK 503.5, its first compile): on the app's Shop card,
    /// Save sits in its own short row above the product name, and the name is centered in the card (its center within 2
    /// points of the card's), at the default text and the largest. Looked up inside the card's own web view ("shopCard",
    /// ShopCardView.swift), never the saved page's (Phase 506's rule); Save by its label as testSaveOnTheShopCard does.
    func testShopCardSaveSitsAboveTheCenteredName() throws {
        let want = try expected()
        let cards = try XCTUnwrap(want["cards"] as? [String: [String: Any]])
        let body = "32/38"
        let visible = try XCTUnwrap(cards[body]?["visible"] as? [[String]])
        let name = try XCTUnwrap(visible.first(where: { $0.first == "productName" })?.last, "the card's product name, from the expected card")
        let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        for (size, extra) in [("default", [String]()), ("largest", largest)] {
            let app = launch(["-shopFixture", Self.fixture, "-shopBody", body] + extra)
            let bar = waitForAnswer(app, try barWords(want, body), "Save above the name (\(size))")
            // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
            XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the bar opened the card (\(size)); the bar says: \(bar.label)")
            // The card's web view by its identifier through element(), as this file finds "shopPage" (any type).
            let card = element(app, "shopCard")
            XCTAssertTrue(card.waitForExistence(timeout: 10), "the card's web view (\(size))")
            // Phase 520: the card's spoken Save with the flag on (RULEBOOK words N2, Fix B's).
            let save = card.buttons["Save this item"]
            // By its first words: at the largest text the name wraps, and WebKit may give each line its own text.
            let firstWords = name.split(separator: " ").prefix(3).joined(separator: " ")
            let title = card.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", firstWords)).firstMatch
            XCTAssertTrue(save.waitForExistence(timeout: 20), "Save, on the card (\(size))")
            XCTAssertTrue(title.waitForExistence(timeout: 10), "the product name, on the card (\(size))")
            keep(app, "shop-card-save-above-name-\(size)")
            XCTAssertLessThanOrEqual(save.frame.maxY, title.frame.minY + 0.5, "Save above the product name (\(size)): Save \(save.frame), the name \(title.frame)")
            XCTAssertEqual(title.frame.midX, card.frame.midX, accuracy: 2, "the name centered in the card (\(size)): the name \(title.frame), the card \(card.frame)")
            app.terminate()
        }
    }

    // MARK: A store's videos (Phase 420)

    /// Dan's iPhone (2026-10-11): SKIMS' and Blush's videos opened full screen,
    /// came back after each swipe, and kept appearing after "Stores". The Shop
    /// browser played no video inside the page (WebKit's default on iPhone), and
    /// a store's script starting its video on her touch put it in the full-screen
    /// player. A saved page (ios/shop/test-pages/store-videos.html) with a muted
    /// video that starts by itself, one with sound, and the store's script
    /// starting them again on a timer and on each touch: the page reports each
    /// video in its top line ("video status muted playing inline; sound paused
    /// ...; scrolled N").
    func testStoreVideosPlayInsideThePage() {
        let app = launch(["-shopFixture", "store-videos", "-shopHoldRead", "-shopPlaces", #"{"favourites":[],"recent":[],"welcomed":true}"#])
        let page = element(app, "shopPage")
        let status = app.webViews.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'video status'")).firstMatch
        XCTAssertTrue(status.waitForExistence(timeout: 30), "the saved page loaded")
        XCTAssertTrue(wait(status, "label CONTAINS 'muted playing inline'", timeout: 15), "the muted video plays by itself, inside the page: \(status.label)")
        XCTAssertTrue(status.label.contains("sound paused"), "a video with sound waits for her tap: \(status.label)")
        keep(app, "store-videos-loaded")

        // Her touch: the store's script starts its videos again. Inside the page, never full screen.
        page.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        sleep(3)
        XCTAssertTrue(page.isHittable, "the page is still in front after a tap (no full-screen player over it)")
        XCTAssertFalse(status.label.contains("fullscreen"), "no video went full screen on her tap: \(status.label)")
        keep(app, "store-videos-tapped")

        // Swipes: the page scrolls, and nothing comes up over it.
        for n in 1...3 {
            page.swipeUp()
            sleep(2)
            XCTAssertTrue(page.isHittable, "swipe \(n): the page is still in front")
            XCTAssertFalse(status.label.contains("fullscreen"), "swipe \(n): no video full screen: \(status.label)")
        }
        let scrolled = Int(status.label.components(separatedBy: "scrolled ").last ?? "") ?? 0
        XCTAssertGreaterThan(scrolled, 300, "the page scrolled under her swipes: \(status.label)")
        keep(app, "store-videos-scrolled")

        // "Stores": the store's page stops, and its videos stay stopped behind the list.
        let stores = app.buttons["shopStores"]
        XCTAssertTrue(stores.isHittable, "Stores can be tapped")
        let home = element(app, "shopHome")
        backToStores(app, until: home, "Stores goes back to the list")
        for second in 1...8 {
            sleep(1)
            XCTAssertTrue(home.isHittable, "\(second) s after Stores the list is still in front: no video came back over it")
        }
        keep(app, "store-videos-after-stores")

        // Away and back: still the list, nothing playing over it.
        XCUIDevice.shared.press(.home)
        sleep(2)
        app.activate()
        XCTAssertTrue(home.waitForExistence(timeout: 10) && home.isHittable, "back from the background, the list, with nothing over it")
        keep(app, "store-videos-after-background")
    }

    /// "Open in Safari" hands the same page to Safari (no store app is installed in the simulator).
    func testOpenInSafariLeavesTheApp() {
        let app = launch(["-shopFixture", Self.fixture])
        XCTAssertTrue(element(app, "shopSizeBar").waitForExistence(timeout: 30))
        XCTAssertTrue(element(app, "shopShare").exists, "Share is in reach")
        app.buttons["shopOpenInSafari"].firstMatch.tap()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 20), "Safari opened the page")
        keep(safari, "shop-open-in-safari")
        safari.terminate()
    }

    // MARK: The loading bar and the page menu (Phase 441)

    /// A menu item beside another in the same open menu: the same label, in the
    /// same column, a few rows away (the bar's own Open in Safari sits elsewhere).
    private func menuItem(_ app: XCUIApplication, _ label: String, besides item: XCUIElement) -> Bool {
        let anchor = item.frame
        return app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).allElementsBoundByIndex.contains { found in
            found.exists && abs(found.frame.midX - anchor.midX) < 60 && abs(found.frame.midY - anchor.midY) < 250
        }
    }

    /// The first element with this label, of any kind (a menu's rows).
    private func labelled(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// The probe's announcements, as words ("Loading Loaded ...").
    private func announcements(_ app: XCUIApplication) -> [String] {
        let probe = element(app, "shopLoadProbe")
        guard probe.exists, probe.label != "none" else { return [] }
        return probe.label.split(separator: " ").map(String.init)
    }

    /// Dan on build 90 (2026-10-18): tapping a link showed nothing for a few
    /// seconds. A page the app serves itself a piece at a time (-shopSlowPage, no
    /// network): the rose bar shows while a page loads and is gone once it has,
    /// Reload is Stop meanwhile and Stop stops it, and VoiceOver hears "Loading"
    /// and "Loaded" once each. Light and dark, with a picture of the bar mid-load.
    func testLoadingBarShowsWhileAPageLoads() {
        defer { XCUIDevice.shared.appearance = .light }
        for look in ["light", "dark"] {
            XCUIDevice.shared.appearance = look == "dark" ? .dark : .light
            // The app's own appearance argument too (MockupProbe's way): run 39161246754's
            // pictures show the device setting alone leaves the app light.
            let app = launch(["-shopSlowPage", "-appearance", look])
            let loading = app.descendants(matching: .any).matching(identifier: "shopLoading")
            let reload = app.buttons["shopReload"]
            let stop = app.buttons["shopStop"]
            // The first page, as it opens; then its end.
            XCTAssertTrue(app.buttons["shopPageTitle"].waitForExistence(timeout: 30), "the test page opened (\(look))")
            // Phase 537: the slow page now takes 12 s (ShopProbe.swift), so the waits on a whole page are longer.
            XCTAssertTrue(reload.waitForExistence(timeout: 45), "the first page loaded, Reload back (\(look))")
            XCTAssertTrue(gone(app, "shopLoading", timeout: 10), "no bar once the page is up (\(look))")
            XCTAssertTrue(appears(whereLabel(app, "shopLoadProbe", "label == 'Loading Loaded'"), timeout: 10), "Loading and Loaded once each: \(announcements(app))")

            // A tapped link: the bar shows at once and fills; Stop in place of Reload.
            let next = app.webViews.links["Next page"]
            XCTAssertTrue(next.waitForExistence(timeout: 10), "the page's link (\(look))")
            let before = announcements(app).count
            next.tap()
            XCTAssertTrue(appears(loading, timeout: 5), "the loading bar shows as the next page loads (\(look))")
            XCTAssertTrue(stop.exists, "Reload is Stop while the page loads (\(look))")
            XCTAssertFalse(reload.exists, "and Reload is gone meanwhile (\(look))")
            Thread.sleep(forTimeInterval: 2)
            keep(app, "store-loading-\(look)")
            XCTAssertTrue(gone(app, "shopLoading", timeout: 40), "the bar is gone once the page has loaded (\(look))")
            XCTAssertTrue(appears(app.buttons.matching(identifier: "shopReload"), timeout: 5), "Stop is Reload again (\(look))")
            XCTAssertTrue(appears(whereLabel(app, "shopLoadProbe", "label ENDSWITH 'Loaded'"), timeout: 10), "Loaded: \(announcements(app))")
            XCTAssertEqual(Array(announcements(app).dropFirst(before)), ["Loading", "Loaded"], "VoiceOver hears Loading and Loaded once each, not each step (\(look))")
            keep(app, "store-loaded-\(look)")

            // Reload, then Stop: the bar goes, Reload comes back.
            reload.tap()
            XCTAssertTrue(appears(loading, timeout: 5), "the bar shows on Reload (\(look))")
            XCTAssertTrue(appears(app.buttons.matching(identifier: "shopStop"), timeout: 5), "Stop, while it reloads (\(look))")
            stop.tap()
            XCTAssertTrue(gone(app, "shopLoading", timeout: 5), "Stop: the bar is gone (\(look))")
            XCTAssertTrue(appears(app.buttons.matching(identifier: "shopReload"), timeout: 5), "Stop: Reload is back (\(look))")
            XCTAssertTrue(appears(whereLabel(app, "shopLoadProbe", "label ENDSWITH 'Stopped'"), timeout: 5), "VoiceOver hears it stopped: \(announcements(app))")

            // Back: another load, its bar, and its end.
            let loadsBeforeBack = announcements(app).filter { $0 == "Loading" }.count
            app.buttons["shopBack"].firstMatch.tap()
            XCTAssertTrue(appears(whereLabel(app, "shopLoadProbe", "label ENDSWITH 'Loaded'"), timeout: 40), "back loads the page before: \(announcements(app))")
            XCTAssertEqual(announcements(app).filter { $0 == "Loading" }.count, loadsBeforeBack + 1, "one Loading for going back: \(announcements(app))")
            XCTAssertTrue(gone(app, "shopLoading", timeout: 5), "no bar once back (\(look))")
            app.terminate()
        }
    }

    // MARK: Phase 502: the store directory's words, and the size bar on a slow page

    /// The words the app shows are src/storeDirectory.js's (one source of truth: ios/scripts/shop-directory-expected.js
    /// writes them into ShopDirectoryExpected.json): the band, every tile's names and "and more", the A to Z sections and
    /// lines, the searches (stores first, then brands; the no-match line), Home's lines, the welcome's and About's, read
    /// from the app's probe; then on screen: the band, a tile, a row, the search's order, a brand, no match, and About.
    func testTheDirectorySaysWhatTheExtensionSays() throws {
        let want = try directory()
        let queries = try XCTUnwrap(want["queries"] as? [String])
        // Phase 520 (the pre-run review, item 8): ShopDirectoryExpected.json holds the flag-off lines, and the Browse tiles'
        // labels are read on a screen the flag-on Shopping for tiles push down; this test is the flag-off directory's.
        let app = launch(["-shopOffline", "-myBody", "32/38", "-shopDirectoryProbe", queries.joined(separator: "|"), "-swimUnderwear", "off"])
        XCTAssertTrue(element(app, "shopDirectoryProbe-band").waitForExistence(timeout: 30), "the directory's probe")
        for key in ["band", "tiles", "aToZ", "searches", "home", "welcome", "about", "shoppingFor", "garments"] {
            let probe = element(app, "shopDirectoryProbe-\(key)")
            let got = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(probe.label.utf8)) as? [String: Any], "\(key): the probe's words: \(probe.label.prefix(200))")
            XCTAssertTrue(NSDictionary(dictionary: ["v": got["v"] as Any]).isEqual(to: ["v": want[key] as Any]),
                          "\(key): the app says \(String(describing: got["v"]).prefix(600)); storeDirectory.js says \(String(describing: want[key]).prefix(600))")
        }
        // On screen.
        let band = try XCTUnwrap(want["band"] as? [String: Any])
        XCTAssertEqual(element(app, "shopBand").label, band["label"] as? String, "the band")
        let tiles = try XCTUnwrap(want["tiles"] as? [[String: Any]])
        for tile in tiles {
            let id = try XCTUnwrap(tile["id"] as? String)
            XCTAssertEqual(element(app, "shopTile-\(id)").label, tile["label"] as? String, "the \(id) tile")
        }
        XCTAssertEqual(app.buttons["shopStore-TJ Maxx"].label, "TJ Maxx, Off-price, many brands", "a row, its line")
        keep(app, "shop-directory")
        let field = openSearch(app)
        field.typeText("nord")
        let results = element(app, "shopResults")
        XCTAssertTrue(results.buttons["shopStore-Nordstrom Rack"].waitForExistence(timeout: 10), "nord: Nordstrom Rack")
        XCTAssertLessThan(results.buttons["shopStore-Nordstrom"].frame.minY, results.buttons["shopStore-Nordstrom Rack"].frame.minY, "in the list's order")
        XCTAssertEqual(results.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'shopBrand-'")).count, 0, "no Your size at a store's own brand")
        clear(app, field)
        field.typeText("costco")
        let none = element(app, "shopNoStore")
        XCTAssertTrue(none.waitForExistence(timeout: 10), "costco: not on the list")
        let searches = try XCTUnwrap(want["searches"] as? [String: [String: Any]])
        XCTAssertEqual(none.label, searches["costco"]?["noMatch"] as? String, "the no-match line")
        keep(app, "shop-search-no-match")
        clear(app, field)
        field.typeText("wacoal")
        let brand = app.buttons["shopBrand-wacoal"]
        XCTAssertTrue(brand.waitForExistence(timeout: 10), "wacoal: a brand, not a store")
        XCTAssertEqual(brand.label, "Your size at Wacoal")
        XCTAssertTrue(app.descendants(matching: .any)["Wacoal isn't a store on the list."].exists, "the brand's line")
        keep(app, "shop-search-brand")
        brand.tap()
        XCTAssertTrue(element(app, "mySizesBrandPage").waitForExistence(timeout: 60), "Your size at Wacoal opens My sizes at Wacoal")
        keep(app, "shop-search-brand-opened")
        app.terminate()
        // About: the only place the counts appear.
        let about = launch(["-shopOffline"], tab: "about")
        let line = element(about, "aboutWhereItWorks")
        XCTAssertTrue(line.waitForExistence(timeout: 20), "About's line")
        XCTAssertEqual(line.label, (want["about"] as? [String: Any])?["text"] as? String, "About's counts, from the data")
        keep(about, "about-where-it-works")
    }

    /// RULEBOOK 497.9 (Mac runs 4 and 5: the iPad's first load said "Your size couldn't be read here." while the page
    /// still loaded). A page the app serves itself (-shopHeldPage: its first lines at once, then a line every 5 seconds
    /// for 150): asked to read while it loads, the bar says "Finding your size / Waiting for the page to finish loading.",
    /// never the failure line, past the read's 30 seconds; at 90 it says "This page is slow to load. / Tap to try
    /// again.", and a tap loads the page again. About 100 seconds, counted in the run's time.
    func testSlowPageWaitsThenSaysSo() {
        let app = launch(["-shopHeldPage", "-shopBody", "32/38"])
        let bar = element(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "the bar on the held page")
        let started = Date()
        let waiting = "Finding your size. Waiting for the page to finish loading."
        // Run 1 (43706275384): the read started by itself as the page began (the page's address arriving), so the bar
        // said the waiting line before any tap. Where it still says "Find my size", her tap starts the read.
        _ = reading(bar, timeout: 15) { $0 == "Find my size" || $0 == waiting }
        if bar.label == "Find my size" { bar.tap() }
        XCTAssertTrue(wait(bar, "label == %@", waiting, timeout: 10), "while it loads: \(bar.label)")
        keep(app, "shop-bar-waiting")
        let failure = whereLabel(app, "shopSizeBar", "label BEGINSWITH %@", "Your size couldn't be read here")
        // Past the read's 30 seconds, well before the 90: never the failure line, still waiting.
        XCTAssertTrue(neverShows(failure, for: max(0, 60 - Date().timeIntervalSince(started))), "never the failure line while the page loads")
        XCTAssertEqual(bar.label, waiting, "still waiting, past 30 seconds")
        let slow = "This page is slow to load. Tap to try again."
        XCTAssertTrue(neverShows(failure, for: 1), "and not the failure line since")
        XCTAssertTrue(wait(bar, "label == %@", slow, timeout: 45), "at 90 seconds: \(bar.label)")
        XCTAssertEqual(failure.count, 0, "and not the failure line")
        keep(app, "shop-bar-slow")
        bar.tap()
        XCTAssertTrue(wait(bar, "label == %@", waiting, timeout: 10), "Tap to try again loads the page again: \(bar.label)")
    }

    /// Dan's change (2026-10-18): the address is a page title, not a field. The
    /// domain with a lock; tapping it, or "…", opens Copy link, Share… and Open in
    /// Safari; Copy link puts the page's full address on the pasteboard. Light and
    /// dark, with a picture of the menu open.
    func testThePageTitleOpensTheLinkMenu() throws {
        let want = try expected()
        let url = try XCTUnwrap(want["url"] as? String, "the saved page's address")
        defer { XCUIDevice.shared.appearance = .light }
        for look in ["light", "dark"] {
            XCUIDevice.shared.appearance = look == "dark" ? .dark : .light
            let app = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-appearance", look])
            XCTAssertTrue(element(app, "shopSizeBar").waitForExistence(timeout: 30), "the saved page (\(look))")
            let title = app.buttons["shopPageTitle"]
            XCTAssertTrue(appears(app.buttons.matching(identifier: "shopPageTitle"), timeout: 10), "the page title (\(look))")
            XCTAssertEqual(title.label, "amazon.com", "the store's domain, as Safari shows it")
            // Phase 502 (run 3): inside a store no "Find your store" bar and no search field at all, on screen or not.
            XCTAssertEqual(app.buttons.matching(identifier: "shopFindYourStore").count, 0, "no Find your store bar inside a store")
            XCTAssertEqual(app.textFields.matching(identifier: "shopSearchField").count, 0, "no search field inside a store")
            // Run 3 (43725900728), and run 2 before it: app.searchFields also holds the store page's own search box,
            // drawn inside the web view (Amazon's "Search Amazon", role="searchbox", at (74, 118) on the iPhone). The page's
            // fields are the web views' own (app.webViews.searchFields, the lookup FitAndShapeUITests uses for the card's
            // web content); every other search field on screen is the app's, and any one of them still fails this.
            // (The page's fields are left out on the query's own line, where fixture-elements.js --check reads it.)
            let window = app.windows.firstMatch.frame
            let pageFields = app.webViews.searchFields.allElementsBoundByIndex.filter { $0.exists }.map { $0.frame }
            let shown = app.searchFields.allElementsBoundByIndex.filter { $0.exists && !pageFields.contains($0.frame) }.filter {
                $0.isHittable && window.intersects($0.frame) && $0.frame.height > 1
            }
            XCTAssertEqual(shown.count, 0, "no app search field on screen inside a store: \(shown.map { $0.frame }) (the page's own: \(pageFields))")

            title.tap()
            let copy = labelled(app, "Copy link")
            XCTAssertTrue(copy.waitForExistence(timeout: 10), "the title opens the menu: Copy link (\(look))")
            for item in ["Share…", "Open in Safari"] {
                XCTAssertTrue(menuItem(app, item, besides: copy), "the menu offers \(item) (\(look))")
            }
            keep(app, "store-page-menu-\(look)")
            copy.tap()
            // What Copy link did, from the app's probes: the pasteboard and VoiceOver's
            // "Link copied". The note on screen lasts 2.5 s, and run 39157204640 found the tap
            // could take longer than that to settle on a store page, so its picture is kept,
            // not waited for.
            keep(app, "store-link-copied-\(look)")
            let pasteboard = element(app, "shopPasteboardProbe")
            XCTAssertTrue(wait(pasteboard, "label == %@", "copied:\(url)", timeout: 10), "Copy link put the page's address on the pasteboard: \(pasteboard.label)")
            XCTAssertTrue(wait(element(app, "shopLoadProbe"), "label ENDSWITH 'Link copied'", timeout: 10), "VoiceOver hears Link copied: \(announcements(app))")
            XCTAssertTrue(gone(app, "shopLinkCopied", timeout: 10), "the note goes by itself (\(look))")

            // The "…" button opens the same menu.
            let more = app.buttons["shopMore"]
            XCTAssertTrue(more.isHittable, "the … button (\(look))")
            more.tap()
            let again = labelled(app, "Copy link")
            XCTAssertTrue(again.waitForExistence(timeout: 10), "… opens the same menu: Copy link (\(look))")
            for item in ["Share…", "Open in Safari"] {
                XCTAssertTrue(menuItem(app, item, besides: again), "… offers \(item) (\(look))")
            }
            keep(app, "store-more-menu-\(look)")
            app.terminate()
        }
    }

    // MARK: Phase 523, Shop option 1 (Dan's pick of 2026-11-27; RULEBOOK 523.13 to 523.16)

    /// With the flag on: each Shopping for tile names Dan's three stores; each store row shows its garment icons, lit as
    /// the store list's own record says (Alo Yoga sells bras only there: its swim and underwear dimmed; Amazon all three);
    /// Shop's top, Browse and the A to Z list kept in dark mode at the default and the largest text, on both devices.
    func testShopOption1TilesAndGarmentIcons() throws {
        let want = try directory()
        let shopping = try XCTUnwrap(want["shoppingFor"] as? [[String: Any]])
        let garments = try XCTUnwrap(want["garments"] as? [String: [String: Any]])
        XCTAssertEqual(garments["aloyoga"]?["lit"] as? [String], ["bras"], "the fixture: Alo Yoga's record, bras only")
        let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        for (look, extra) in [("dark", ["-appearance", "dark"]), ("dark-largest", ["-appearance", "dark"] + largest)] {
            let app = launch(["-shopOffline", "-myBody", "32/38", "-swimUnderwear", "on"] + extra)
            XCTAssertTrue(element(app, "shopBand").waitForExistence(timeout: 30), "Shop (\(look))")
            keep(app, "shop-option1-top-\(look)")
            for tile in shopping {
                let id = try XCTUnwrap(tile["id"] as? String)
                // The pre-run review (Part 2, finding 1): the tiles are a lazy grid, one column at the largest text, so a
                // tile below the screen isn't made until it is scrolled to.
                let button = element(app, "shopTile-\(id)")
                var down = 0
                while !button.waitForExistence(timeout: 2) && down < 12 { app.swipeUp(velocity: .slow); down += 1 }
                XCTAssertTrue(button.exists, "the \(id) tile (\(look))")
                XCTAssertEqual(button.label, tile["label"] as? String, "the \(id) tile names Dan's stores (\(look))")
            }
            var tries = 0
            let browse = element(app, "shopTile-big")
            while !(browse.exists && browse.isHittable) && tries < 20 { app.swipeUp(velocity: .slow); tries += 1 }
            keep(app, "shop-option1-browse-\(look)")
            for id in ["aloyoga", "amazon", "target"] {
                let icons = element(app, "shopGarments-\(id)")
                XCTAssertTrue(icons.exists, "\(id)'s garment icons (\(look))")
                XCTAssertEqual(icons.label, garments[id]?["label"] as? String, "\(id)'s icons lit as its record says (\(look))")
            }
            XCTAssertEqual(element(app, "shopGarments-aloyoga").label, "Bras sized here", "Alo Yoga: swim and underwear dimmed")
            let row = element(app, "shopGarments-aloyoga")
            tries = 0
            // Slowly (finding 2: a flung swipe can carry the row past the top and on to the list's end).
            while !row.isHittable && tries < 60 { app.swipeUp(velocity: .slow); tries += 1 }
            keep(app, "shop-option1-atoz-\(look)")
            app.terminate()
        }
    }
}
