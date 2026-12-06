// Phase 469 (Dan, 2026-11-04): Saved bras, driven in the simulator on iPhone and on iPad
// (.github/workflows/ios.yml). These run on the next Mac run, in the 1.0.8 release phase:
// this phase has no Mac run. Their words are the lines Dan approved
// (SAVED_BRAS_469_ANSWERS.md); ios/ios.test.js checks each against them without a Mac.
//
// The app's Saved tab (Home, Shop, Saved, My sizes, About) in light and dark, at the
// usual and the largest text sizes, in portrait and landscape; the Shop tab's card saving a
// real frozen listing; and one list with Safari's extension, through the app's stand-in for it
// (-sharingProbe, App/SharingProbe.swift), its messages answered by the code the extension's
// handler runs. The pull requests' simulator builds have no App Group, so the one step not
// covered is Safari carrying the messages to the handler: Dan's 1.0.8 iPhone checklist has it.
// Every launch keeps everything in memory, so no test meets another's. Demo bodies only.

import XCTest

final class SavedBrasUITests: XCTestCase {
    private static let fixture = "amazon-B00DS4V7HU"
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    override func setUp() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String], tab: String = "saved") -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab, "-welcomed"] + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-saved-\(name)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func any(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any)[id]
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
        XCTAssertTrue(shown.waitForExistence(timeout: 60), message)
    }

    private func labelBecomes(_ element: XCUIElement, _ label: String, timeout: TimeInterval = 15) -> Bool {
        let want = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == %@", label), object: element)
        return XCTWaiter().wait(for: [want], timeout: timeout) == .completed
    }

    /// Whether the app's window reports portrait (taller than wide) within the time given, with the entry laid out
    /// for it (no wider than the window, and on screen) and in the same place on two reads a quarter second apart,
    /// so the turn has finished, not just begun. (At the largest text the entry can be taller than the window.)
    /// Phase 485 (Dan, 2026-11-13, after Mac run 3, 43425697878): asked while the iPad was still turning back from
    /// landscape, XCTest could not work out whether Remove was hittable ("Activation point invalid").
    private func windowIsPortrait(_ app: XCUIApplication, settledOn entry: XCUIElement, timeout: TimeInterval = 15) -> Bool {
        let window = app.windows.firstMatch
        let deadline = Date().addingTimeInterval(timeout)
        var last = CGRect.null
        while Date() < deadline {
            let frame = window.frame
            let placed = entry.exists ? entry.frame : CGRect.null
            if frame.width > 0 && frame.width < frame.height && !placed.isEmpty && placed.width <= frame.width && placed.intersects(frame) {
                if placed == last { return true }
                last = placed
            } else {
                last = .null
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.25))
        }
        return false
    }

    /// The Saved tab, by what a screen reader hears. Found by its words, as the iPad's floating tabs are no tab bar
    /// (ShopUITests.tabRow). Phase 520 (the 1.1.0 audit, F6.8 / F10.1; RULEBOOK words N3): since the flip these run the app
    /// as 1.1.0 ships it, the flag on, where the tab is "Saved, [n]" ("Saved bras, [n]" with the flag off).
    private func savedTab(_ app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Saved, '")).firstMatch
    }

    private func tap(_ app: XCUIApplication, tabNamed predicate: NSPredicate, _ what: String) {
        let found = app.descendants(matching: .any).matching(predicate)
        let until = Date().addingTimeInterval(20)
        while Date() < until {
            if let item = found.allElementsBoundByIndex.first(where: { $0.exists && $0.isHittable }) {
                item.tap()
                return
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        }
        XCTFail("the \(what) tab")
    }

    private func openList(_ app: XCUIApplication) {
        tap(app, tabNamed: NSPredicate(format: "label BEGINSWITH 'Saved, '"), "Saved")
        XCTAssertTrue(any(app, "savedBrasList").waitForExistence(timeout: 15), "the Saved tab opened")
    }

    private func openTab(_ app: XCUIApplication, _ name: String) {
        tap(app, tabNamed: NSPredicate(format: "label == %@", name), name)
    }

    /// The tab, tapped from Home; the empty state says how to save one, and the tab says none yet.
    func testTheEmptyListSaysHowToSaveOne() {
        let app = launch(["-savedSeed", "0"], tab: "home")
        XCTAssertTrue(savedTab(app).waitForExistence(timeout: 30), "the tab is there with nothing saved")
        XCTAssertEqual(savedTab(app).label, "Saved, none yet")
        openList(app)
        XCTAssertEqual(any(app, "savedBrasEmpty").label, "Nothing saved yet. Open a bra, swimsuit or underwear, then tap Save on its card, and it will wait here.")
        // Phase 520 (RULEBOOK words P6): how the list works, with no privacy line.
        XCTAssertEqual(any(app, "savedBrasWhere").label, "Saved is one list for the Measured Size app and Safari.")
        XCTAssertFalse(any(app, "savedBrasClear").exists, "nothing to clear")
        keep(app, "empty")
    }

    /// Each entry is what the card said, newest first, dated; a photo that fails leaves the placeholder; remove and
    /// clear all, with its second press.
    func testTheListShowsWhatTheCardSaid() {
        let app = launch(["-savedSeed", "3", "-savedPhotos"])
        XCTAssertTrue(labelBecomes(savedTab(app), "Saved, 3"), savedTab(app).label)
        let first = any(app, "savedBrasOpen-0")
        XCTAssertTrue(first.waitForExistence(timeout: 15), "the newest entry")
        XCTAssertEqual(first.label, "Open Demo Bra 0 at Demo Store", "newest first, by the card's brand and style")
        XCTAssertEqual(any(app, "savedBrasOpen-1").label, "Open Demo Bra 1 at Demo Store")
        let value = first.value as? String ?? ""
        XCTAssertTrue(value.contains("Recommended size, 34DD"), value)
        XCTAssertTrue(value.contains("Best Match"), value)
        XCTAssertTrue(value.contains("Saved ") && value.contains(": in stock"), "the stock line, with its date: \(value)")
        let sister = any(app, "savedBrasOpen-1").value as? String ?? ""
        XCTAssertTrue(sister.contains("36D") && sister.contains("Your sister size, a close fit") && sister.contains(": sold out"), "a sister size that led, and why: \(sister)")
        XCTAssertEqual(any(app, "savedBrasRemove-0").label, "Remove Demo Bra 0 from Saved")
        // Phase 471: the list's footer is drawn only while it is on screen, and three rows can push it below a
        // phone's; scrolled to, read, and scrolled back to the first row.
        let under = any(app, "savedBrasUnderList")
        var scrolls = 0
        while !under.exists && scrolls < 6 { app.swipeUp(); scrolls += 1 }
        XCTAssertTrue(under.label == "This is what your card said the day you saved each one. Open one to read it fresh.")
        let removeFirst = any(app, "savedBrasRemove-0")
        while !(removeFirst.exists && removeFirst.isHittable) && scrolls > -6 { app.swipeDown(); scrolls -= 1 }
        // The seeded photos' address can't load: the row stays, with its placeholder, and the app keeps running.
        XCTAssertEqual(app.state, .runningForeground)
        keep(app, "list")
        any(app, "savedBrasRemove-0").tap()
        XCTAssertTrue(labelBecomes(any(app, "savedBrasOpen-0"), "Open Demo Bra 1 at Demo Store"), "Remove took that one")
        let clear = any(app, "savedBrasClear")
        if !clear.isHittable { app.swipeUp() }
        XCTAssertEqual(clear.label, "Clear all")
        clear.tap()
        XCTAssertTrue(labelBecomes(clear, "Press again to clear all 2"), "the first press only asks: \(clear.label)")
        XCTAssertTrue(any(app, "savedBrasOpen-0").exists, "nothing cleared yet")
        keep(app, "clear-armed")
        clear.tap()
        XCTAssertTrue(any(app, "savedBrasEmpty").waitForExistence(timeout: 15), "the second press cleared them")
        XCTAssertTrue(labelBecomes(savedTab(app), "Saved, none yet"), "the tab says so")
    }

    /// Tapping an entry goes to the Shop tab and opens its listing there.
    func testAnEntryOpensItsListing() {
        let app = launch(["-savedSeed", "1"])
        let entry = any(app, "savedBrasOpen-0")
        XCTAssertTrue(entry.waitForExistence(timeout: 30), "the entry")
        entry.tap()
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: any(app, "savedBrasList"))
        XCTAssertEqual(XCTWaiter().wait(for: [gone], timeout: 60), .completed, "the Saved tab stepped aside")
        XCTAssertTrue(app.buttons["shopStores"].waitForExistence(timeout: 60), "in the Shop tab, inside a store: Stores, at the top left")
        XCTAssertFalse(any(app, "shopHome").exists, "the listing, not the list of stores")
        keep(app, "opened")
    }

    /// The Shop tab's card, on a real frozen listing: Save, its words and label, and the tab counts it.
    func testSaveOnTheShopCard() {
        let app = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38"], tab: "shop")
        let bar = any(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 60), "the size bar")
        let answered = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS 'Match' OR label CONTAINS 'size'"), object: bar)
        XCTAssertEqual(XCTWaiter().wait(for: [answered], timeout: 120), .completed, "the bar answered: \(bar.label)")
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the card opened")
        // Phase 520: the card's spoken words with the flag on (RULEBOOK words N2, Fix B's).
        let save = app.webViews.buttons["Save this item"]
        XCTAssertTrue(save.waitForExistence(timeout: 20), "Save, on the card, with its label")
        keep(app, "card-save")
        save.tap()
        let saved = app.webViews.buttons["Saved, tap to remove"]
        XCTAssertTrue(saved.waitForExistence(timeout: 15), "saved: its words and label")
        XCTAssertTrue(app.webViews.buttons["Saved, 1"].exists, "the card's link counts it")
        keep(app, "card-saved")
        // Tapping it again removes the bra.
        saved.tap()
        XCTAssertTrue(save.waitForExistence(timeout: 15), "removed")
        save.tap()
        XCTAssertTrue(saved.waitForExistence(timeout: 15), "saved again")
        // The list, in the card as in the extension.
        app.webViews.buttons["Saved, 1"].tap()
        // The list's own Remove (its heading, flag on, is "Saved", the word the saved button shows too).
        XCTAssertTrue(app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Remove '")).firstMatch.waitForExistence(timeout: 15), "the list opens in place")
        keep(app, "card-list")
        app.buttons["shopCardDone"].tap()
        XCTAssertEqual(app.state, .runningForeground)
        // Back out of the store, where the tabs are: Saved counts it, and shows it.
        backToStores(app, until: any(app, "shopHome"), "the stores list, after Stores")
        XCTAssertTrue(labelBecomes(savedTab(app), "Saved, 1"), savedTab(app).label)
        openList(app)
        XCTAssertTrue(any(app, "savedBrasOpen-0").waitForExistence(timeout: 15), "the bra she saved")
    }

    /// One list: what the app holds shows in Safari's card, and a removal in either is gone from the other.
    func testTheAppAndSafariShareOneList() {
        let app = launch(["-savedSeed", "2", "-sharingProbe"], tab: "mysizes")
        let open = app.buttons["sharingProbeOpen"]
        XCTAssertTrue(open.waitForExistence(timeout: 30), "the stand-in for Safari's extension")
        open.tap()
        let link = app.webViews.buttons["Saved, 2"]
        XCTAssertTrue(link.waitForExistence(timeout: 30), "Safari's card counts what the app holds")
        link.tap()
        let remove = app.webViews.buttons["Remove Demo Bra 0 from Saved"]
        XCTAssertTrue(remove.waitForExistence(timeout: 15), "Safari's list shows it")
        keep(app, "safari-list")
        remove.tap()
        let removed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: remove)
        XCTAssertEqual(XCTWaiter().wait(for: [removed], timeout: 15), .completed, "removed in Safari")
        // Phase 471: closed by its own Done, as SharingUITests closes it; a swipe could land on the card's web page.
        app.buttons["sharingProbeDone"].tap()
        let closed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: app.buttons["sharingProbeDone"])
        XCTAssertEqual(XCTWaiter().wait(for: [closed], timeout: 15), .completed, "the stand-in for Safari closed")
        // Back in the app: the one bra left.
        XCTAssertTrue(labelBecomes(savedTab(app), "Saved, 1"), "gone from the app: \(savedTab(app).label)")
        openList(app)
        any(app, "savedBrasRemove-0").tap()
        XCTAssertTrue(any(app, "savedBrasEmpty").waitForExistence(timeout: 15), "removed in the app")
        openTab(app, "My sizes")
        XCTAssertTrue(open.waitForExistence(timeout: 15), "the stand-in again")
        open.tap()
        XCTAssertTrue(app.webViews.buttons["Saved, none yet"].waitForExistence(timeout: 30), "gone in Safari")
    }

    /// Light and dark, usual and largest text, portrait and landscape: nothing cut off, every control reachable.
    func testEveryLookAndSize() {
        for appearance in ["light", "dark"] {
            for size in [[String](), Self.largest] {
                let name = "\(appearance)\(size.isEmpty ? "" : "-largest")"
                let app = launch(["-savedSeed", "3", "-appearance", appearance] + size)
                let first = any(app, "savedBrasOpen-0")
                XCTAssertTrue(first.waitForExistence(timeout: 15), "the entry (\(name))")
                keep(app, "list-\(name)")
                XCUIDevice.shared.orientation = .landscapeLeft
                XCTAssertTrue(first.waitForExistence(timeout: 15), "the entry in landscape (\(name))")
                keep(app, "list-\(name)-landscape")
                XCUIDevice.shared.orientation = .portrait
                // Phase 485: Remove is looked for only once the window reports portrait (Mac run 3 asked mid-turn).
                XCTAssertTrue(windowIsPortrait(app, settledOn: first), "back in portrait (\(name)): \(app.windows.firstMatch.frame)")
                var swipes = 0
                let remove = any(app, "savedBrasRemove-0")
                // Phase 471: looked for both ways; at the largest text a swipe can carry it past the top.
                while !(remove.exists && remove.isHittable) && swipes < 6 {
                    app.swipeUp()
                    swipes += 1
                }
                while !(remove.exists && remove.isHittable) && swipes < 12 {
                    app.swipeDown()
                    swipes += 1
                }
                XCTAssertTrue(remove.exists && remove.isHittable, "Remove can be reached (\(name))")
                app.terminate()
            }
        }
    }
}
