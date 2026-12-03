// Phase 460 (Dan's brief, app features, 2026-10-22, and his coordinator's addendum of
// 2026-10-24): the size she wears now, Share my sizes and the re-measure reminder,
// checked by the 1.0.5 release build's run in the simulator (there is no Mac here, so
// these first run there). Every launch keeps nothing on disk (MySizesProbe.swift), and no
// test reaches a store. The words they expect are the engine's own
// (MySizesFixtureExpected.json, written by ios/mySizes.test.js). Each test keeps
// screenshots, named for the device, for Dan's check in light and dark, at normal and the
// largest text (the addendum, item 18).
//
//   Home's size card in both states (the general line; her honest line and "Edit"), and
//   the re-measure row under it; the size she wears now picked in its sheet; the welcome's
//   optional step and "Skip"; the share chooser and the text she sees before the share
//   sheet; About's "Reminders" row on and off; and "Delete my saved data" clearing the size
//   she wears now, the measurement date and the reminder.

import XCTest

final class AppFeaturesUITests: XCTestCase {
    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
    private static let looks: [(name: String, args: [String])] = [("normal", []), ("largest", largest)]
    private static let general = "It may not be the size you wear now: each store labels sizes its own way, and Measured Size shows yours in theirs."

    private func launch(_ extra: [String], tab: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab] + extra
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

    /// Phase 465 (the 1.0.6 release build's runs 103 and 104): nothing on screen carries the identifier, counted in one
    /// pass every half second, as in ShopUITests; one `exists == false` check of a first match took up to 9.2 s there.
    private func gone(_ app: XCUIApplication, _ id: String, timeout: TimeInterval) -> Bool {
        let matches = app.descendants(matching: .any).matching(identifier: id)
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if matches.count == 0 { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < deadline
        return matches.count == 0
    }

    /// Scrolls until the element is on screen, or gives up.
    private func reveal(_ app: XCUIApplication, _ target: XCUIElement, up: Bool = true) {
        var tries = 0
        while !(target.exists && target.isHittable) && tries < 12 {
            if up { app.swipeUp() } else { app.swipeDown() }
            tries += 1
        }
    }

    /// Phase 461 (the release's review before the first compile): on screen whichever way the list has
    /// scrolled, down first, then back up. A List makes no cell it hasn't shown, at the largest text too.
    private func show(_ app: XCUIApplication, _ target: XCUIElement) {
        reveal(app, target)
        if !(target.exists && target.isHittable) { reveal(app, target, up: false) }
    }

    /// Phase 461: a SwiftUI Toggle flips from its switch, at the row's trailing end; a tap on the row's
    /// middle can land on its label, which doesn't flip it (GuideScreenProbe flips Settings' switches so).
    private func flip(_ app: XCUIApplication, _ toggle: XCUIElement) {
        show(app, toggle)
        let before = toggle.value as? String
        toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
        // Phase 508 (run 44173718354, the iPhone at the largest text): switching off, the tap landed while the list was
        // still settling from show()'s swipes, stopped the scroll and left the switch on, so "Scheduled" kept its date.
        // Switching off (no permission prompt can be up), the tap is tried again until the value changes, three times
        // at most. Switching on, iOS asks for permission then (allowNotifications()); its tap is checked below.
        guard before == "1" else {
            // Phase 522 (the 1.1.0 TestFlight run #135, 45798164882, the iPhone's first test): switching on, the switch
            // shows on as soon as the app asks iOS (AboutView's `turningOn`), before any answer; there it stayed off for
            // the whole recording, so the app was never asked. Not on within 3 s, it is tapped once more (its own step in
            // the results, so a run says it happened); still off, the test fails saying so.
            // (Not when iOS has already said no: the switch is back off then, with "Notifications are off" under it.)
            // Phase 537 (Dan, 2026-12-03; the public copy's run 47115762750, the iPhone: "two taps on it left it off"): on a slow
            // Mac a first tap can take effect after 3 s, and the second tap then turned the switch off again. 15 s before the
            // second tap, 20 s after it.
            if !wait(toggle, "value == %@", "1", timeout: 15) && !element(app, "aboutReminderRefused").exists {
                XCTContext.runActivity(named: "The switch stayed off after its tap; tapped once more") { _ in
                    show(app, toggle)
                    toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
                }
                XCTAssertTrue(wait(toggle, "value == %@", "1", timeout: 20),
                              "The switch never changed: two taps on it left it off, so the app never asked iOS")
            }
            return
        }
        for _ in 0..<2 where !wait(toggle, "value != %@", "1", timeout: 3) {
            show(app, toggle)
            toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
        }
    }

    private func tab(_ app: XCUIApplication, _ name: String) {
        // Run 1 (43706275384, the iPad): just after a popover closed, no tab was tappable yet; waited for, up to 10 s.
        var item: XCUIElement?
        let deadline = Date().addingTimeInterval(10)
        repeat {
            item = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", name)).allElementsBoundByIndex.first { $0.isHittable }
            if item == nil { RunLoop.current.run(until: Date().addingTimeInterval(0.5)) }
        } while item == nil && Date() < deadline
        // Still none tappable: the tab by its place (a coordinate tap needs no hittable element).
        if item == nil {
            let any = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", name)).firstMatch
            if any.exists {
                any.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
                return
            }
        }
        XCTAssertNotNil(item, "the \(name) tab")
        item?.tap()
    }

    /// Phase 502 (RULEBOOK 497.5): Phase 460's whole line and its button sit behind the "?" after "It may not be the
    /// size you wear now." under her size; opened, and waited for.
    private func openMore(_ app: XCUIApplication) {
        let more = app.buttons["homeSizeMore"]
        XCTAssertTrue(more.waitForExistence(timeout: 30), "the ? under her size")
        // At the largest text the "?" starts below the first screen, under the iPhone's tab bar: scrolled up until it is
        // wholly above the bar (the iPad's tabs float at the top), then back down if it went past the top.
        let bar = app.tabBars.firstMatch
        let bottom = { bar.exists && bar.frame.minY > 0 ? bar.frame.minY : app.windows.firstMatch.frame.maxY }
        var tries = 0
        while !(more.isHittable && more.frame.maxY < bottom() - 4 && more.frame.minY > 60) && tries < 8 {
            if more.frame.maxY >= bottom() - 4 || !more.isHittable { app.swipeUp() } else { app.swipeDown() }
            tries += 1
        }
        XCTAssertEqual(more.label, "More about your size.")
        more.tap()
        XCTAssertTrue(app.buttons["homeWearNow"].waitForExistence(timeout: 10), "the ? opens the line and its button")
    }

    /// Phase 502: closes the "?" popover: iOS's own dismiss region where it has one, else a tap at the window's left edge,
    /// half way down (the popover is at most 360 points wide and sits by the "?", toward the right).
    private func closeMore(_ app: XCUIApplication) {
        let region = app.otherElements["PopoverDismissRegion"]
        if region.exists && region.isHittable {
            region.tap()
        } else {
            app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: 0.5)).tap()
        }
    }

    private func fixture() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "MySizesFixtureExpected", withExtension: "json"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func wearNowLine(_ worn: String) throws -> String {
        let rows = try XCTUnwrap(fixture()["wearNow"] as? [[String: Any]])
        return try XCTUnwrap(rows.first { $0["worn"] as? String == worn }?["line"] as? String)
    }

    /// Phase 522 (the 1.1.0 TestFlight run #135): the suite's long wait for a slow screen (Home's size, My sizes' sizes),
    /// for iOS's question about notifications, which can be slow on a cold simulator's first test.
    private static let slowWait: TimeInterval = 60
    /// Set when the interruption monitor answered iOS's question.
    private var promptAnswered = false

    /// Phase 522: iOS's question about notifications, answered "Allow" by an interruption monitor for the rest of the
    /// test (XCTest drops it when the test ends), whenever it blocks a tap or a swipe, as well as by
    /// allowNotifications()'s own look. Only an "Allow" that can still be tapped: one the look has just tapped may be
    /// on its way out.
    private func watchForNotificationsQuestion() {
        _ = addUIInterruptionMonitor(withDescription: "iOS's question about notifications") { [weak self] alert in
            let allow = alert.buttons["Allow"]
            guard allow.exists && allow.isHittable else { return false }
            allow.tap()
            self?.promptAnswered = true
            return true
        }
    }

    /// iOS's question about notifications, answered "Allow" where it shows (the first time in a run). Phase 522 (run #135,
    /// the iPhone's first test: none within the old 10 s, nothing scheduled): looked for every half second for up to
    /// `timeout`, the suite's long wait unless a test asks for less; the look ends as soon as the reminder is set
    /// ("Remind me after" or a date under "Scheduled"), or iOS said no, since later in a run iOS asks nothing. Tapped
    /// here, the question is waited out (2 s at most) before the test goes on. True when the question was answered, here
    /// or by the monitor.
    @discardableResult
    private func allowNotifications(_ app: XCUIApplication, until scheduled: XCUIElement, timeout: TimeInterval = AppFeaturesUITests.slowWait) -> Bool {
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow"]
        let months = element(app, "aboutReminderMonths")
        let refused = element(app, "aboutReminderRefused")
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if promptAnswered { return true }
            if allow.exists {
                allow.tap()
                _ = wait(allow, "exists == false", timeout: 2)
                return true
            }
            if months.exists || refused.exists || (scheduled.exists && scheduled.label != "Scheduled: none") { return false }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < deadline
        return promptAnswered
    }

    /// Phase 537 (the public copy's run 47044486969, the iPad's first test on a just-booted simulator: "answered Allow, and
    /// nothing was scheduled" after 20 s; its pre-run review): the reminder is waited for as long as a slow screen, and iOS's
    /// Allow tapped again whenever it is still on screen (a tap can land mid-animation and be lost), every 5 s. A wait and a
    /// tap only: what the test checks is unchanged.
    private func waitForReminder(_ app: XCUIApplication, _ scheduled: XCUIElement, timeout: TimeInterval = AppFeaturesUITests.slowWait) -> Bool {
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow"]
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if allow.exists && allow.isHittable { allow.tap() }
            if wait(scheduled, "label ENDSWITH %@", "10:00", timeout: 5) { return true }
        } while Date() < deadline
        return false
    }

    /// Phase 522: what a reminder that wasn't set says, so a run tells the causes apart.
    /// Phase 537: and what the screen showed then (iOS's Allow still up; the switch; "Remind me after", which shows once iOS
    /// said yes), so a run tells a lost tap, a slow answer and a failed schedule apart.
    private func reminderNotSet(_ app: XCUIApplication, _ scheduled: XCUIElement, answered: Bool) -> String {
        if element(app, "aboutReminderRefused").exists { return "iOS answered no to notifications: \(scheduled.label)" }
        let allowUp = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow"].exists
        let switchValue = app.switches["aboutReminder"].exists ? (app.switches["aboutReminder"].value as? String ?? "?") : "not found"
        let seen = "(iOS's Allow still on screen: \(allowUp); the switch: \(switchValue); Remind me after shown: \(element(app, "aboutReminderMonths").exists))"
        if answered { return "iOS's question was answered Allow, and nothing was scheduled: \(scheduled.label) \(seen)" }
        return "No prompt appeared: iOS's question about notifications didn't show while the test looked, after the switch "
            + "turned on (or was answered earlier in this run), and nothing was scheduled: \(scheduled.label) \(seen)"
    }

    // MARK: Home's size card, both states, and the re-measure row

    /// The card: her size, her measurements, one honest line (the general one without the size she wears
    /// now, hers with it, never both), then the small text button, then its two buttons. More than six
    /// months after she measured, a slim row under the card, which she can close.
    func testHomeSizeCardBothStatesAndMeasuredRow() throws {
        let sister = try wearNowLine("34DD")
        for appearance in ["light", "dark"] {
            for look in Self.looks {
                // Not set: the general line and "Add the size you wear now"; measured today, no row.
                var app = launch(["-myBody", "32/38", "-appearance", appearance] + look.args + Self.flagOff, tab: "home")
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
                // Phase 502: under her size, the line's first sentence and the "?", then Update measurements.
                XCTAssertEqual(element(app, "homeShortLine").label, "It may not be the size you wear now.")
                XCTAssertLessThan(element(app, "homeShortLine").frame.maxY, app.buttons["homeUpdate"].frame.minY + 1, "then Update measurements")
                XCTAssertFalse(element(app, "homeAgeRow").exists, "measured today: no row")
                keep(app, "home-card-not-set-\(appearance)-\(look.name)-text")
                openMore(app)
                XCTAssertEqual(element(app, "homeGeneralLine").label, Self.general)
                XCTAssertFalse(element(app, "homeWearNowLine").exists, "one line, not two")
                XCTAssertEqual(app.buttons["homeWearNow"].label, "Add the size you wear now")
                XCTAssertLessThan(element(app, "homeGeneralLine").frame.maxY, app.buttons["homeWearNow"].frame.minY + 1, "the small button under the line")
                keep(app, "home-more-not-set-\(appearance)-\(look.name)-text")
                app.terminate()
                // Set, a sister size, measured 200 days ago: her line in the general one's place, "Edit", and the row.
                app = launch(["-myBody", "32/38", "-myWearNow", "34DD", "-myMeasuredDaysAgo", "200", "-appearance", appearance] + look.args + Self.flagOff, tab: "home")
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
                let row = element(app, "homeAgeLine")
                XCTAssertTrue(row.waitForExistence(timeout: 30), "the re-measure row")
                openMore(app)
                let line = element(app, "homeWearNowLine")
                XCTAssertTrue(line.waitForExistence(timeout: 30), "her line")
                XCTAssertEqual(line.label, sister)
                XCTAssertFalse(element(app, "homeGeneralLine").exists, "one line, not two")
                XCTAssertEqual(app.buttons["homeWearNow"].label, "Edit the size you wear now")
                keep(app, "home-more-set-\(appearance)-\(look.name)-text")
                // Closed by a tap outside it.
                closeMore(app)
                XCTAssertTrue(gone(app, "homeWearNowLine", timeout: 10), "the popover closes")
                XCTAssertTrue(row.waitForExistence(timeout: 30), "the re-measure row")
                XCTAssertTrue(row.label.hasPrefix("Measured in ") && row.label.hasSuffix(". Update anytime."), row.label)
                XCTAssertGreaterThan(element(app, "homeAgeRow").frame.minY, element(app, "homeSizeCard").frame.maxY - 1, "under the card, outside it")
                keep(app, "home-card-set-with-row-\(appearance)-\(look.name)-text")
                reveal(app, app.buttons["homeAgeDismiss"])
                app.buttons["homeAgeDismiss"].tap()
                XCTAssertTrue(gone(app, "homeAgeRow", timeout: 10), "closed")
                keep(app, "home-row-closed-\(appearance)-\(look.name)-text")
                app.terminate()
            }
        }
    }

    // MARK: The picker

    /// "Add the size you wear now": a band and a cup from the ladders, DDD/F where they pair, "I'm not
    /// sure" first; Save puts her line on Home; "Remove" takes it away.
    func testWearNowPicker() throws {
        let different = try wearNowLine("34C")
        for appearance in ["light", "dark"] {
            for look in Self.looks {
                let app = launch(["-myBody", "32/38", "-appearance", appearance] + look.args + Self.flagOff, tab: "home")
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
                openMore(app)
                app.buttons["homeWearNow"].tap()
                let band = element(app, "wearNowBand")
                XCTAssertTrue(band.waitForExistence(timeout: 10), "the picker")
                XCTAssertFalse(app.buttons["wearNowSave"].isEnabled, "nothing to save until both are picked")
                keep(app, "wear-now-picker-\(appearance)-\(look.name)-text")
                // Phase 461 (build 97's run, iPhone only): at the largest text the band menu's "34" sits below what an
                // iPhone menu shows and can't be tapped; the picker is photographed there, and picked at normal text.
                if look.name == "largest" {
                    app.terminate()
                    continue
                }
                band.tap()
                // Phase 520 (known item 1; RULEBOOK words N25): the empty choice is "Band" ("Band: I'm not sure" was cut off).
                XCTAssertTrue(app.buttons["Band"].waitForExistence(timeout: 5) || app.staticTexts["Band"].exists, "Band, first")
                app.buttons["34"].firstMatch.tap()
                element(app, "wearNowCup").tap()
                XCTAssertTrue(app.buttons["DDD/F"].waitForExistence(timeout: 5), "DDD/F where the ladder pairs them")
                keep(app, "wear-now-cups-\(appearance)-\(look.name)-text")
                app.buttons["C"].firstMatch.tap()
                app.buttons["wearNowSave"].tap()
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 15), "back on Home")
                openMore(app)
                let line = element(app, "homeWearNowLine")
                XCTAssertTrue(line.waitForExistence(timeout: 15))
                XCTAssertEqual(line.label, different)
                app.buttons["homeWearNow"].tap()
                XCTAssertTrue(app.buttons["wearNowClear"].waitForExistence(timeout: 10), "Remove, once one is saved")
                app.buttons["wearNowClear"].tap()
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 15), "back on Home")
                openMore(app)
                XCTAssertTrue(element(app, "homeGeneralLine").waitForExistence(timeout: 15), "the general line is back")
                app.terminate()
            }
        }
    }

    /// Setup: after her measurements, the optional step; "Skip" finishes setup.
    func testWelcomeAsksWhatSheWearsNowAndSkips() {
        let app = XCUIApplication()
        // Phase 520 (the pre-run review, item 1): Home's "?" after Skip is the flag-off Home's.
        app.launchArguments = ["-firstRun", "-shopOffline"] + Self.flagOff
        app.launch()
        XCTAssertTrue(element(app, "welcome").waitForExistence(timeout: 30))
        app.textFields["mySizesUnderbust"].tap()
        app.textFields["mySizesUnderbust"].typeText("32")
        app.textFields["mySizesBust"].tap()
        app.textFields["mySizesBust"].typeText("38")
        app.buttons["mySizesSave"].firstMatch.tap()
        let skip = app.buttons["wearNowSkip"]
        XCTAssertTrue(skip.waitForExistence(timeout: 30), "the optional step")
        XCTAssertTrue(app.staticTexts["The size you wear now"].exists)
        keep(app, "welcome-wear-now")
        skip.tap()
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "setup finished: Home")
        openMore(app)
        XCTAssertEqual(element(app, "homeGeneralLine").label, Self.general)
    }

    // MARK: Share my sizes

    /// The chooser: the first five brands picked (no favorites here), the text she will share shown
    /// before the share sheet, a brand added, and the share sheet.
    func testShareChooserAndPreview() throws {
        let want = try XCTUnwrap(fixture()["share"] as? [String: Any])
        for appearance in ["light", "dark"] {
            for look in Self.looks {
                let app = launch(["-myBody", "32/38", "-appearance", appearance] + look.args, tab: "mysizes")
                let share = app.buttons["mySizesShare"]
                XCTAssertTrue(share.waitForExistence(timeout: 60), "Share my sizes")
                share.tap()
                let text = element(app, "shareText")
                // Phase 461 (build 98's run, iPad at the largest text): the sheet is a 580-point-tall popover whose
                // first paragraph fills it, so the List hadn't made the text's row yet; the sheet is scrolled to it.
                XCTAssertTrue(element(app, "shareSheet").waitForExistence(timeout: 30), "the chooser")
                var scrolls = 0
                while !text.waitForExistence(timeout: 5) && scrolls < 6 { app.swipeUp(); scrolls += 1 }
                XCTAssertTrue(text.exists, "the text, before the share sheet")
                // Phase 461 (build 97's run): selectable text can carry its words as its value, not its label.
                let words = text.label.isEmpty ? (text.value as? String ?? "") : text.label
                XCTAssertTrue(words.hasPrefix("My bra sizes, from Measured Size"), words)
                XCTAssertTrue(words.hasSuffix("Find your size at measuredsize.com"), words)
                XCTAssertFalse(words.contains("underbust") || words.contains("You've been buying"), "sizes only")
                keep(app, "share-chooser-\(appearance)-\(look.name)-text")
                if look.name == "normal" {
                    // The sheet's own field: My sizes underneath has one with the same prompt (Phase 461).
                    let inSheet = app.navigationBars["Share my sizes"].searchFields.firstMatch
                    let search = inSheet.exists ? inSheet : (app.searchFields.allElementsBoundByIndex.last ?? app.searchFields.firstMatch)
                    search.tap()
                    search.typeText(want["search"] as? String ?? "glamorise")
                    let brand = app.buttons["shareBrand-glamorise"]
                    XCTAssertTrue(brand.waitForExistence(timeout: 10))
                    if !brand.isSelected { brand.tap() }
                    XCTAssertTrue(wait(text, "label CONTAINS %@ OR value CONTAINS %@", "Glamorise: ", "Glamorise: ", timeout: 10), "Glamorise in the text: \(text.label)")
                    keep(app, "share-chooser-picked-\(appearance)")
                    // Phase 461 (build 98's run, iPhone): while the search is active the sheet's bar holds only the
                    // field and "Close", so Share isn't there; the search is closed first (the pick stays).
                    let closeSearch = app.navigationBars["Share my sizes"].buttons["Close"]
                    if closeSearch.exists { closeSearch.tap() }
                    let send = app.buttons["shareSend"]
                    XCTAssertTrue(send.waitForExistence(timeout: 10), "Share, once the search is closed")
                    XCTAssertTrue(wait(text, "label CONTAINS %@ OR value CONTAINS %@", "Glamorise: ", "Glamorise: ", timeout: 10), "still Glamorise in the text: \(text.label)")
                    send.tap()
                    // The system sheet's names are Apple's own (Phase 461): any of them, or the button covered by it.
                    let sheet = app.otherElements["ActivityListView"]
                    let shown = sheet.waitForExistence(timeout: 15) || app.navigationBars["UIActivityContentView"].exists
                        || app.descendants(matching: .any).matching(identifier: "ActivityListView").firstMatch.exists || !send.isHittable
                    XCTAssertTrue(shown, "the iPhone's own share sheet")
                    keep(app, "share-sheet-\(appearance)")
                }
                app.terminate()
            }
        }
    }

    // MARK: The reminder

    /// About, "Reminders": off to start; on (iOS asks once), one reminder pending at 10 am six months on;
    /// off, nothing pending.
    func testReminderRowOnAndOff() {
        watchForNotificationsQuestion()
        // Phase 522: the first pass looks for iOS's question as long as a slow screen; by the later ones it has been
        // answered (iOS asks once a run), so they look for 20 s at most (the old helper's 10 s, and some), in case
        // "Remind me after" and "Scheduled" are both off screen at the largest text.
        var firstPass = true
        for appearance in ["light", "dark"] {
            for look in Self.looks {
                let app = launch(["-myBody", "32/38", "-appearance", appearance] + look.args, tab: "about")
                let toggle = app.switches["aboutReminder"]
                reveal(app, toggle)
                XCTAssertTrue(toggle.waitForExistence(timeout: 30), "the Reminders row")
                XCTAssertEqual(toggle.value as? String, "0", "off by default")
                let scheduled = element(app, "aboutReminderScheduled")
                show(app, scheduled)
                XCTAssertTrue(wait(scheduled, "label == %@", "Scheduled: none", timeout: 10), scheduled.label)
                keep(app, "about-reminder-off-\(appearance)-\(look.name)-text")
                flip(app, toggle)
                let answered = allowNotifications(app, until: scheduled, timeout: firstPass ? Self.slowWait : 20)
                firstPass = false
                show(app, scheduled)
                XCTAssertTrue(waitForReminder(app, scheduled),
                              "one reminder, at 10 am: \(reminderNotSet(app, scheduled, answered: answered))")
                XCTAssertFalse(scheduled.label.contains("more than one"), scheduled.label)
                // Phase 465 (run 101, the iPhone at the largest text): with Phase 464's taller rows, scrolling down to
                // "Scheduled" took the switch's row off the top, and the List made no cell for it ("No matches found
                // for Descendants matching type Switch"); it is scrolled back into view before its value is read.
                show(app, toggle)
                XCTAssertEqual(toggle.value as? String, "1")
                let months = element(app, "aboutReminderMonths")
                show(app, months)
                XCTAssertTrue(months.waitForExistence(timeout: 10), "Remind me after: 6 months")
                keep(app, "about-reminder-on-\(appearance)-\(look.name)-text")
                flip(app, toggle)
                show(app, scheduled)
                XCTAssertTrue(wait(scheduled, "label == %@", "Scheduled: none", timeout: 10), "off: nothing pending")
                app.terminate()
            }
        }
    }

    // MARK: Delete my saved data

    /// "Delete my saved data" clears the size she wears now, the measurement date and the dismissed row
    /// with everything else, and removes the pending reminder.
    func testDeleteClearsWearNowDateRowAndReminder() {
        // Phase 537 (the public copy's run 47044486969): the reminder waited for with waitForReminder(), here and in
        // testReminderRowOnAndOff.
        let app = launch(["-myBody", "32/38", "-myWearNow", "34C", "-myMeasuredDaysAgo", "200"] + Self.flagOff, tab: "about")
        let toggle = app.switches["aboutReminder"]
        reveal(app, toggle)
        XCTAssertTrue(toggle.waitForExistence(timeout: 30), "the Reminders row")
        // Phase 522 (run #135: this test, the iPhone's first, stopped here with "Scheduled: none").
        watchForNotificationsQuestion()
        let scheduled = element(app, "aboutReminderScheduled")
        flip(app, toggle)
        let answered = allowNotifications(app, until: scheduled)
        show(app, scheduled)
        XCTAssertTrue(waitForReminder(app, scheduled), reminderNotSet(app, scheduled, answered: answered))
        tab(app, "Home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
        // Phase 502: her line is behind the "?".
        openMore(app)
        XCTAssertTrue(element(app, "homeWearNowLine").waitForExistence(timeout: 60))
        closeMore(app)
        XCTAssertTrue(gone(app, "homeWearNowLine", timeout: 10), "the popover closes")
        XCTAssertTrue(element(app, "homeAgeRow").waitForExistence(timeout: 30))
        reveal(app, app.buttons["homeAgeDismiss"])
        app.buttons["homeAgeDismiss"].tap()
        reveal(app, app.buttons["homeUpdate"], up: false)
        app.buttons["homeUpdate"].tap()
        let delete = app.buttons["mySizesDelete"]
        reveal(app, delete)
        XCTAssertTrue(delete.waitForExistence(timeout: 10))
        delete.tap()
        delete.tap()
        XCTAssertTrue(app.descendants(matching: .any)["Add your measurements to see your size"].waitForExistence(timeout: 15), "everything deleted")
        keep(app, "home-after-delete")
        // Measured again today: no size she wears now, and the date is today's (no row).
        app.buttons["homeUpdate"].tap()
        app.textFields["mySizesUnderbust"].tap()
        app.textFields["mySizesUnderbust"].typeText("32")
        app.textFields["mySizesBust"].tap()
        app.textFields["mySizesBust"].typeText("38")
        app.buttons["mySizesSaveBar"].tap()
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
        XCTAssertFalse(element(app, "homeAgeRow").exists, "the old date is gone")
        openMore(app)
        XCTAssertEqual(element(app, "homeGeneralLine").label, Self.general, "the size she wears now is gone")
        closeMore(app)
        XCTAssertTrue(gone(app, "homeGeneralLine", timeout: 10), "the popover closes")
        tab(app, "About")
        show(app, toggle)
        XCTAssertEqual(toggle.value as? String, "0", "the reminder is off")
        show(app, scheduled)
        XCTAssertTrue(wait(scheduled, "label == %@", "Scheduled: none", timeout: 10), "and nothing is pending: \(scheduled.label)")
        keep(app, "about-after-delete")
    }

    // MARK: Phase 508 (SU-2): waist and hips, behind the swimUnderwear flag

    /// A Debug launch with the flag on (AppFlags.swimUnderwear); a Release build has no such argument.
    private static let flagOn = ["-swimUnderwear", "on"]
    /// Phase 520 (the 1.1.0 audit, F10.1 / F11.7): since the flip the source's flag is on. Home's "?" with Phase 460's line and
    /// "Add the size you wear now", and the old size card, are the flag-off Home (a bra-only hotfix); their tests, and the
    /// flag-off pass below, set the flag off themselves.
    private static let flagOff = ["-swimUnderwear", "off"]
    /// RULEBOOK 497.5 and 497.11, word for word (src/measurementValidation.js OPTIONAL_MEASUREMENTS; HomeView.swift).
    private static let rowLine = "For swim and underwear sizes, add your waist and hips."
    private static let rowLink = "Add waist and hips"
    private static let groupHeading = "For swim and underwear (optional)"
    private static let optionalBoxes = [("mySizesWaist", "Waist", "Around your natural waist, the narrowest point."),
                                        ("mySizesHips", "Hips", "Around the fullest part of your hips.")]

    /// The cursor in a box, tried up to three times, then the text typed (SharingUITests' type(), which Phase 419's
    /// runs needed: a tap that lands as the keyboard moves the form can miss).
    private func typeInto(_ field: XCUIElement, _ text: String, _ app: XCUIApplication, _ step: String) {
        var focused = false
        for _ in 0..<3 {
            field.tap()
            if wait(field, "hasKeyboardFocus == true", timeout: 5) {
                focused = true
                break
            }
        }
        guard focused else {
            keep(app, "no-cursor-\(step)")
            XCTFail("\(field.identifier) did not take the cursor after three taps (\(step))")
            return
        }
        field.typeText(text)
    }

    /// Flag off: no row on Home, and Update measurements has no group and no waist or hips box, as on main. Phase 513: and
    /// none of SU-10's Home (no tab card, no "Your Measured Size", no Fit guides row: the two guides, as on main).
    func testWaistAndHipsAreNowhereWithTheFlagOff() {
        let app = launch(["-myBody", "32/38"] + Self.flagOff, tab: "home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
        XCTAssertTrue(gone(app, "homeAddWaistHips", timeout: 3), "no waist and hips row on Home with the flag off")
        for id in ["homeSizeTabs", "homeSizeTab-swim", "homeSizeInfo", "homeAddHips", "homeFitGuides", "homeSwimTop", "homeUnderwearSize"] {
            XCTAssertTrue(gone(app, id, timeout: 1), "no \(id) with the flag off (Phase 513)")
        }
        XCTAssertTrue(element(app, "homeFitGuide").exists && element(app, "homeShapeGuide").exists, "the two guides, as on main")
        XCTAssertEqual(app.buttons["homeUpdate"].label, "Update measurements", "Update measurements, as on main")
        reveal(app, app.buttons["homeUpdate"], up: false)
        app.buttons["homeUpdate"].tap()
        XCTAssertTrue(app.textFields["mySizesUnderbust"].waitForExistence(timeout: 15), "Update measurements")
        app.swipeUp()
        for id in ["mySizesOptional", "mySizesOptionalHeading", "mySizesWaist", "mySizesHips"] {
            XCTAssertTrue(gone(app, id, timeout: 2), "no \(id) in the form with the flag off")
        }
        keep(app, "flag-off-form")
    }

    /// Phase 513 (SU-10; Dan's home-sizes.png): flag on, no hips saved, Underwear asks in place, "Underwear is sized by your
    /// hips." / "Add your hips ›" (RULEBOOK 512.11), replacing SU-2's separate row (gone from Home); it opens Update
    /// measurements at its group (497.11): the heading on screen without her scrolling, each measurement's label, line and
    /// box. At the default text and the largest; the pictures are the screens for Dan's look.
    func testHomeRowOpensTheFormAtTheGroup() {
        for look in Self.looks {
            let app = launch(["-myBody", "32/38"] + Self.flagOn + look.args, tab: "home")
            XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home (\(look.name))")
            XCTAssertTrue(gone(app, "homeAddWaistHips", timeout: 3), "SU-2's row is not on Home: the card asks in place (\(look.name))")
            let underwearTab = app.buttons["homeSizeTab-underwear"]
            reveal(app, underwearTab, up: false)
            underwearTab.tap()
            let row = element(app, "homeAddHips")
            XCTAssertTrue(row.waitForExistence(timeout: 30), "Underwear asks for her hips in place (\(look.name))")
            XCTAssertEqual(row.label, "Add your hips", "the link's words (\(look.name))")
            XCTAssertEqual(row.value as? String, "Underwear is sized by your hips.", "the line's words (\(look.name))")
            keep(app, "waist-hips-home-row-\(look.name)")
            reveal(app, row)
            row.tap()
            let heading = element(app, "mySizesOptionalHeading")
            XCTAssertTrue(heading.waitForExistence(timeout: 15), "the form's optional group (\(look.name))")
            // Polled every half second, as gone() polls, until the form has scrolled to its group.
            let deadline = Date().addingTimeInterval(10)
            while !(heading.exists && heading.isHittable) && Date() < deadline { RunLoop.current.run(until: Date().addingTimeInterval(0.5)) }
            XCTAssertTrue(heading.isHittable, "opened at the group: its heading on screen (\(look.name))")
            XCTAssertEqual(heading.label, Self.groupHeading, "the group's heading (\(look.name))")
            for (id, label, line) in Self.optionalBoxes {
                XCTAssertTrue(app.textFields[id].exists, "\(label)'s box (\(look.name))")
                XCTAssertEqual(app.textFields[id].label, label, "\(label)'s box is named (\(look.name))")
                // A WholeWords line, found by its label as testDeleteClearsWearNowDateRowAndReminder finds one.
                XCTAssertTrue(app.descendants(matching: .any)[line].exists, "\(label)'s line on where to measure (\(look.name))")
            }
            keep(app, "waist-hips-form-group-\(look.name)")
            app.terminate()
        }
    }

    /// Flag on: waist and hips typed are saved beside her measurements, her bra size is what it was, the card's ask goes
    /// once they are saved (Phase 513: Underwear's "Add your hips ›", in place of SU-2's row), and the form opens again with
    /// what she typed. A demo body.
    func testWaistAndHipsSaveAndTheRowGoes() {
        let app = launch(["-myBody", "32/38"] + Self.flagOn, tab: "home")
        let size = app.staticTexts["homeYourSize"]
        XCTAssertTrue(size.waitForExistence(timeout: 60), "Home")
        let before = size.label
        app.buttons["homeSizeTab-underwear"].tap()
        let row = element(app, "homeAddHips")
        XCTAssertTrue(row.waitForExistence(timeout: 30), "Underwear's ask in place")
        reveal(app, row)
        row.tap()
        let waist = app.textFields["mySizesWaist"]
        let hips = app.textFields["mySizesHips"]
        XCTAssertTrue(waist.waitForExistence(timeout: 15), "the waist box")
        // The form has filled its boxes from what is saved before anything is typed (its load would replace a box typed
        // first), as SharingUITests.saveInApp() waits for "the form opened with what is saved".
        XCTAssertTrue(wait(app.textFields["mySizesUnderbust"], "value == %@", "32", timeout: 15), "the form opened with what is saved")
        typeInto(waist, "29", app, "waist")
        typeInto(hips, "40.5", app, "hips")
        keep(app, "waist-hips-typed")
        app.buttons["mySizesSaveBar"].tap()
        XCTAssertTrue(gone(app, "mySizesOptional", timeout: 15), "saved, the form closes")
        XCTAssertTrue(element(app, "homeUnderwearSize").waitForExistence(timeout: 60), "Underwear now shows her size")
        XCTAssertTrue(gone(app, "homeAddHips", timeout: 30), "the ask goes once her hips are saved")
        keep(app, "waist-hips-home-after-save")
        app.buttons["homeSizeTab-bra"].tap()
        XCTAssertTrue(size.waitForExistence(timeout: 60), "Home's Bra tab again")
        XCTAssertTrue(wait(size, "label == %@", before, timeout: 30), "her bra size is what it was: \(size.label), was \(before)")
        reveal(app, app.buttons["homeUpdate"], up: false)
        app.buttons["homeUpdate"].tap()
        XCTAssertTrue(waist.waitForExistence(timeout: 15), "the form again")
        XCTAssertTrue(wait(waist, "value == %@", "29", timeout: 15), "the form opens with her waist: \(String(describing: waist.value))")
        XCTAssertTrue(wait(hips, "value == %@", "40.5", timeout: 15), "and her hips: \(String(describing: hips.value))")
        keep(app, "waist-hips-form-saved")
    }

    /// Flag on, with both already saved (a demo body's): no row on Home; the form shows them.
    func testNoRowOnceWaistAndHipsAreSaved() {
        let app = launch(["-myBody", "32/38/29/40.5"] + Self.flagOn, tab: "home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
        reveal(app, app.buttons["homeUpdate"], up: false)
        app.buttons["homeUpdate"].tap()
        let waist = app.textFields["mySizesWaist"]
        XCTAssertTrue(waist.waitForExistence(timeout: 15), "the group shows with the flag on")
        XCTAssertTrue(wait(waist, "value == %@", "29", timeout: 15), "her saved waist: \(String(describing: waist.value))")
        XCTAssertTrue(wait(app.textFields["mySizesHips"], "value == %@", "40.5", timeout: 15), "her saved hips")
        app.buttons["Cancel"].firstMatch.tap()
        XCTAssertTrue(gone(app, "mySizesOptional", timeout: 15), "the form closed")
        XCTAssertTrue(gone(app, "homeAddWaistHips", timeout: 5), "no row: both are saved")
        keep(app, "waist-hips-saved-no-row")
    }
}
