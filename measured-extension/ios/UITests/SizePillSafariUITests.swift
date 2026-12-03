// Phase 420 (Dan's iPhone, 2026-10-11): the size pill crashed Target's page in
// Safari. Phase 416's pill opened the card in a frame on the page, and Safari
// crashes a page's web content process when an extension page in a frame on it
// calls the tabs API, which the card does first. Now the pill asks the
// extension's background script to open Safari's own card (action.openPopup).
//
// This drives Safari itself, in the simulator, on a saved Target listing that
// ios.yml serves on the Mac as www.target.com (ios/scripts/target-listing-server.js;
// GitHub's Macs meet Target's bot checks and notices live). The page's top line,
// "Saved listing, load N", counts the server's answers, so a reload shows.
//
// Measured Size switched on and allowed on target.com (Settings), her demo
// body saved in the card on the saved home page, then on the listing: the pill
// tapped five times in a row. Each tap opens Safari's own card, and the page is
// never reloaded, never left, and never replaced by Safari's crash page.
//
// Runs where ios.yml started the server (MEASURED_TARGET_SERVED=1); skipped
// elsewhere. The names sort after every other test class, so the Settings it
// changes come last.
//
// Opt-in (Dan, 2026-10-11): ios.yml serves the listing only for Run workflow
// with "safari pill", never on a pull request. On the PR's run 38155986456 the
// iPad passed all three (the pill opened Safari's own card five times; the
// server served the listing once), but on the iPhone simulator Safari's Page
// Menu was tapped and its Measured Size row was not found, so no measurements
// were saved and no pill could show (the listing loaded once, never reloaded).
// The same step had failed in the phase's probe run 2 and passed in run 1, and
// the run's artifacts don't show the menu, so it is a Safari-driving step that
// can't be relied on in a pull request's one Mac run. The release's real check
// is Dan's iPhone in TestFlight.

import XCTest

final class SizePillSafariUITests: XCTestCase {
    static let home = "https://www.target.com/"
    static let listing = "https://www.target.com/p/maidenform-women-39-s-2pk-wireless-bra-black-almond-34c/-/A-92795543"

    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    private var device: String { pad ? "ipad" : "iphone" }

    override func setUpWithError() throws {
        guard ProcessInfo.processInfo.environment["MEASURED_TARGET_SERVED"] == "1" else {
            throw XCTSkip("opt-in: Run workflow with \"safari pill\", which serves the saved Target listing (MEASURED_TARGET_SERVED=1)")
        }
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    private func keep(_ name: String, _ app: XCUIApplication) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "pill-\(device)-\(name).png"
        shot.lifetime = .keepAlways
        add(shot)
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = "pill-\(device)-\(name).txt"
        tree.lifetime = .keepAlways
        add(tree)
    }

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

    private func dismissSafariCards(_ safari: XCUIApplication) {
        let notNow = safari.buttons["Not Now"].firstMatch
        if notNow.exists && notNow.isHittable { notNow.tap(); sleep(1) }
    }

    /// Safari's crash words ("This webpage was reloaded…", "A problem repeatedly occurred…"), if shown.
    private func crashWords(_ safari: XCUIApplication) -> String? {
        let hit = safari.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] 'problem repeatedly occurred' OR label CONTAINS[c] 'webpage was reloaded'")).firstMatch
        return hit.exists ? hit.label : nil
    }

    private func loadLine(_ safari: XCUIApplication) -> XCUIElement {
        safari.webViews.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Saved listing, load'")).firstMatch
    }

    /// The pill: a button in a closed shadow root, which the tree shows by its label in any role.
    private func pill(_ safari: XCUIApplication) -> XCUIElement {
        safari.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == 'Measured Size: find my size'")).firstMatch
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
            // A popover: a tap beside it closes it; on the saved page's own top line, never a store link.
            let line = loadLine(safari)
            if line.exists { line.tap() } else { safari.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.92)).tap() }
        } else {
            card(safari).swipeDown(velocity: .fast)
        }
        sleep(2)
    }

    /// Measured Size from Safari's menu (iPhone: the Page Menu; iPad: Manage Extensions).
    private func openFromMenu(_ safari: XCUIApplication) -> Bool {
        let opener: XCUIElement
        if pad {
            let hits = safari.buttons.matching(NSPredicate(format: "label == 'Manage Extensions'"))
            opener = (0..<hits.count).map { hits.element(boundBy: $0) }.first { $0.exists && $0.isHittable && $0.frame.minY < 140 } ?? hits.firstMatch
        } else {
            opener = safari.buttons["Page Menu"].firstMatch
        }
        guard opener.waitForExistence(timeout: 10) else { return false }
        opener.tap()
        sleep(2)
        for query in [safari.cells, safari.menuItems, safari.buttons] {
            let row = query.matching(NSPredicate(format: "label BEGINSWITH 'Measured Size'")).firstMatch
            if row.exists && row.isHittable && row.frame.height < 90 {
                row.tap()
                sleep(3)
                return true
            }
        }
        return false
    }

    func test1SwitchedOnAndAllowedOnTarget() {
        let ours = XCUIApplication()
        ours.launch()
        sleep(2)
        ours.terminate()
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        settings.launch()
        sleep(2)
        for label in ["Apps", "Safari", "Extensions", "Measured Size"] {
            guard let hit = find(settings, label) else {
                keep("settings-not-found-\(label)", settings)
                XCTFail("Settings: \(label) not found")
                return
            }
            hit.tap()
            sleep(2)
        }
        let toggle = settings.switches["Allow Extension"].exists ? settings.switches["Allow Extension"] : settings.switches.firstMatch
        if toggle.exists && (toggle.value as? String) != "1" {
            toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
            sleep(2)
        }
        XCTAssertEqual(toggle.value as? String, "1", "Measured Size is switched on in Safari")
        let row = find(settings, "target.com", swipes: 3)
        XCTAssertNotNil(row, "target.com is among its websites")
        row?.tap()
        sleep(1)
        let allow = settings.cells.matching(NSPredicate(format: "label == 'Allow'")).firstMatch
        if allow.exists { allow.tap(); sleep(1) }
        keep("s-target-allowed", settings)
        settings.terminate()
    }

    func test2DemoBodySaved() {
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        sleep(2)
        dismissSafariCards(safari)
        XCUIDevice.shared.system.open(URL(string: Self.home)!)
        XCTAssertTrue(safari.webViews.staticTexts["A saved page for Measured Size's UI test."].waitForExistence(timeout: 30), "the saved home page loaded")
        dismissSafariCards(safari)
        XCTAssertTrue(openFromMenu(safari), "Measured Size opened from Safari's menu")
        let always = safari.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Always Allow'")).firstMatch
        if always.exists {
            always.tap()
            sleep(2)
            let thisSite = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'This Website'")).firstMatch
            if thisSite.exists { thisSite.tap() }
            sleep(3)
        }
        let popup = card(safari)
        XCTAssertTrue(popup.waitForExistence(timeout: 10), "the card is open")
        XCTAssertTrue(popup.textFields.element(boundBy: 1).waitForExistence(timeout: 10), "its form asks for her measurements")
        // A demo body, never Dan's.
        popup.textFields.element(boundBy: 0).tapAndType("32", in: safari)
        popup.textFields.element(boundBy: 1).tapAndType("38", in: safari)
        popup.buttons["Save measurements"].tap()
        sleep(2)
        let next = popup.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Continue'")).firstMatch
        if next.exists { next.tap(); sleep(2) }
        keep("b-saved", safari)
        closeCard(safari)
    }

    func test3TappingThePillNeverReloadsOrCrashesThePage() {
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        sleep(2)
        XCUIDevice.shared.system.open(URL(string: Self.listing)!)
        let line = loadLine(safari)
        XCTAssertTrue(line.waitForExistence(timeout: 30), "the saved listing loaded")
        dismissSafariCards(safari)
        let firstLoad = line.label
        let button = pill(safari)
        XCTAssertTrue(button.waitForExistence(timeout: 20), "the pill shows on the listing")
        keep("t0-pill", safari)
        for tap in 1...5 {
            // The pill steps aside while both corners are over the store's controls: scroll on until it is back.
            for _ in 0..<4 where !(pill(safari).exists && pill(safari).isHittable) {
                safari.webViews.firstMatch.swipeUp()
                sleep(2)
            }
            XCTAssertTrue(pill(safari).isHittable, "tap \(tap): the pill can be tapped")
            pill(safari).tap()
            let opened = card(safari).waitForExistence(timeout: 10)
            keep("t\(tap)-after-tap", safari)
            XCTAssertNil(crashWords(safari), "tap \(tap): Safari's crash page or reload notice: \(crashWords(safari) ?? "")")
            XCTAssertTrue(opened, "tap \(tap): Safari's own card opened (action.openPopup)")
            sleep(3)
            XCTAssertNil(crashWords(safari), "tap \(tap), 3 s on: \(crashWords(safari) ?? "")")
            closeCard(safari)
            XCTAssertTrue(loadLine(safari).waitForExistence(timeout: 5), "tap \(tap): still the listing")
            XCTAssertEqual(loadLine(safari).label, firstLoad, "tap \(tap): the page was never reloaded")
        }
        keep("t-end", safari)
    }
}
