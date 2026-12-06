// Phase 419: her measurements, entered once for the app and the Safari
// extension, driven in the simulator on iPhone and on iPad
// (.github/workflows/ios.yml).
//
// Safari's extension is the app's stand-in for it (-sharingProbe,
// App/SharingProbe.swift): the extension's own popup.html, run at an address
// of its own with storage of its own, as Safari runs it, its
// sendNativeMessage answered by the code the extension's handler runs
// (ios/Shared/SharedMeasurements.swift). Closing it is coming back to the app.
// The app side is the My sizes tab, driven by taps as she uses it. Every
// launch keeps everything in memory, the shared record too, so no test meets
// another's. Each test keeps screenshots, named for the device.
//
// Its state line (sharingProbeState) is JSON: which of the popup's views shows
// ("form", "saved", "result"), the measurements in Safari's storage ("saved":
// "32/38" or "none"), whether the popup keeps a time for them ("stamped"), and
// the card's privacy line.

import XCTest

final class SharingUITests: XCTestCase {
    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", "mysizes", "-sharingProbe"] + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-sharing-\(name)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    /// Taps a box and types once it has the cursor (MySizesUITests' way).
    private func type(_ text: String, into field: XCUIElement, _ app: XCUIApplication, _ step: String) {
        var focused = false
        for _ in 0..<3 {
            field.tap()
            let has = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hasKeyboardFocus == true"), object: field)
            if XCTWaiter().wait(for: [has], timeout: 5) == .completed {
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

    // MARK: The app's side: the My sizes tab

    /// Saves measurements in the app's form: the tab's own when nothing is saved, Update measurements otherwise.
    private func saveInApp(_ app: XCUIApplication, _ underbust: String, _ bust: String, _ step: String) {
        let editing = app.buttons["mySizesEdit"].exists
        if editing { app.buttons["mySizesEdit"].tap() }
        let underbustField = app.textFields["mySizesUnderbust"]
        let bustField = app.textFields["mySizesBust"]
        XCTAssertTrue(underbustField.waitForExistence(timeout: 15), "the app's measurements form (\(step))")
        if editing {
            // The form fills in what is saved a moment after it opens; typing before that would be overwritten.
            let filled = NSPredicate(format: "value != '' AND NOT (value BEGINSWITH 'e.g.')")
            XCTAssertEqual(XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: filled, object: underbustField)], timeout: 15), .completed,
                           "the form opened with what is saved (\(step))")
        }
        let clear = String(repeating: XCUIKeyboardKey.delete.rawValue, count: 8)
        type(clear + underbust, into: underbustField, app, "\(step)-underbust")
        type(clear + bust, into: bustField, app, "\(step)-bust")
        app.buttons["mySizesSaveBar"].tap()
        XCTAssertTrue(appShows(app, underbust, bust), "the app saved \(underbust)/\(bust) (\(step))")
    }

    /// The app shows her size from these measurements.
    private func appShows(_ app: XCUIApplication, _ underbust: String, _ bust: String, timeout: TimeInterval = 60) -> Bool {
        let measured = app.descendants(matching: .any)["mySizesMeasured"]
        let want = NSPredicate(format: "label CONTAINS %@", "\(underbust)\" underbust, \(bust)\" bust")
        return XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: want, object: measured)], timeout: timeout) == .completed
            && app.staticTexts["mySizesYourSize"].exists
    }

    /// The app has nothing saved: the tab asks for her measurements.
    private func appIsEmpty(_ app: XCUIApplication) -> Bool {
        app.descendants(matching: .any)["Your size at every brand"].waitForExistence(timeout: 30) && !app.staticTexts["mySizesYourSize"].exists
    }

    private func deleteInApp(_ app: XCUIApplication) {
        app.buttons["mySizesEdit"].tap()
        let delete = app.buttons["mySizesDelete"]
        XCTAssertTrue(delete.waitForExistence(timeout: 15), "Delete my saved data, in the app's form")
        let kept = app.descendants(matching: .any)["mySizesKeptLine"]
        XCTAssertTrue(kept.exists, "the line about what the app keeps")
        XCTAssertTrue(kept.label.contains("Measured Size in Safari uses the same measurements, and deleting your saved data here deletes it there too."), "the app says deleting here deletes in Safari too: \(kept.label)")
        // Phase 520 (the pre-run review): the flag-on form is taller (the waist and hips group), so brought into view first.
        var moves = 0
        while !delete.isHittable && moves < 8 { app.swipeUp(); moves += 1 }
        keep(app, "app-delete")
        delete.tap()
        delete.tap()
    }

    // MARK: Safari's side: the stand-in for its extension

    private var state: (XCUIApplication) -> XCUIElement = { $0.staticTexts["sharingProbeState"] }

    private func openSafari(_ app: XCUIApplication) {
        let open = app.buttons["sharingProbeOpen"]
        XCTAssertTrue(open.waitForExistence(timeout: 15), "the stand-in for Safari's extension")
        open.tap()
        if !state(app).waitForExistence(timeout: 10) {
            keep(app, "safari-button-tap-missed")
            open.tap()
        }
        XCTAssertTrue(state(app).waitForExistence(timeout: 30), "Safari's popup opened")
    }

    private func closeSafari(_ app: XCUIApplication) {
        // Phase 465 (the 1.0.6 release build's runs 103 and 104): the stand-in gone, counted in one pass every half
        // second, as in ShopUITests; one `exists == false` check of a first match took up to 9.2 s there.
        let gone = { (timeout: TimeInterval) -> Bool in
            let matches = app.staticTexts.matching(identifier: "sharingProbeState")
            let deadline = Date().addingTimeInterval(timeout)
            repeat {
                if matches.count == 0 { return true }
                RunLoop.current.run(until: Date().addingTimeInterval(0.5))
            } while Date() < deadline
            return matches.count == 0
        }
        app.buttons["sharingProbeDone"].tap()
        // Phase 465 (run 101, the iPhone, testTheMostRecentSaveWins): Done was tapped (the tap delivered) while the app
        // under the stand-in re-laid My sizes for the measurements the stand-in had just saved, and the stand-in stayed
        // up; the same steps passed where the app had nothing to re-lay (testSavedInSafariTheAppHasThem) and on the
        // iPad. As openSafari() does for its button, a tap that didn't take is kept as a picture and tapped once more;
        // the stand-in must still close, and the app still show the save.
        if !gone(5) {
            keep(app, "safari-done-tap-missed")
            app.buttons["sharingProbeDone"].tap()
        }
        XCTAssertTrue(gone(15), "back in the app")
    }

    /// How many times the popup has loaded, from a reading of the state line.
    private func loads(_ label: String) -> Int {
        guard let range = label.range(of: #""loads":(\d+)"#, options: .regularExpression) else { return 0 }
        return Int(label[range].filter(\.isNumber)) ?? 0
    }

    /// Waits until Safari's popup shows `view` with `saved` in its storage (and, with `loads`, after that many loads), and
    /// returns the state line as it showed them. Phase 465 (before the 1.0.6 release build's run 105): the one reading
    /// that passed, so a test's further checks read what the wait saw, never a later reading of a line that changes.
    @discardableResult
    private func safariShows(_ app: XCUIApplication, view: String, saved: String, loads: Int? = nil, _ what: String, timeout: TimeInterval = 30) -> String {
        var wanted = ["\"view\":\"\(view)\"", "\"saved\":\"\(saved)\""]
        if let loads { wanted.append("\"loads\":\(loads)") }
        let parts = wanted
        var shown: String?
        let want = NSPredicate { object, _ in
            guard let line = object as? XCUIElement, line.exists else { return false }
            let label = line.label
            guard parts.allSatisfy({ label.contains($0) }) else { return false }
            shown = label
            return true
        }
        let ok = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: want, object: state(app))], timeout: timeout) == .completed
        XCTAssertTrue(ok, "\(what): Safari's popup shows \(view) with \(saved); it shows \(state(app).label)")
        return ok ? (shown ?? "") : ""
    }

    // MARK: The tests

    /// Saved in the app, Safari's extension has them, and its card says they are shared.
    func testSavedInTheAppSafariHasThem() {
        let app = launch(["-myNoData"])
        saveInApp(app, "32", "38", "app-first")
        keep(app, "app-saved")
        openSafari(app)
        let shown = safariShows(app, view: "result", saved: "32/38", "saved in the app")
        XCTAssertTrue(shown.contains("\"stamped\":true"), "Safari keeps the time of the save it took")
        // Phase 520 (the pre-run review, item 7): RULEBOOK words P2 removed Safari's privacy line from the card (Fix B).
        XCTAssertTrue(shown.contains("\"privacy\":\"\""), "no privacy line on the card (P2): \(shown)")
        keep(app, "safari-has-them")
    }

    /// Saved in Safari's extension, the app has them.
    func testSavedInSafariTheAppHasThem() {
        let app = launch(["-myNoData"])
        XCTAssertTrue(appIsEmpty(app), "nothing saved in the app")
        openSafari(app)
        safariShows(app, view: "form", saved: "none", "nothing saved anywhere")
        app.buttons["sharingProbeSave3440"].tap()
        safariShows(app, view: "result", saved: "34/40", "saved in Safari")
        keep(app, "safari-saved")
        closeSafari(app)
        XCTAssertTrue(appShows(app, "34", "40"), "back in the app, it has Safari's measurements")
        keep(app, "app-has-them")
    }

    /// Deleting in either place deletes in both.
    func testDeletingInEitherDeletesBoth() {
        let app = launch(["-myBody", "32/38"])
        XCTAssertTrue(appShows(app, "32", "38"), "saved in the app")
        // Deleted in Safari: gone from the app.
        openSafari(app)
        safariShows(app, view: "result", saved: "32/38", "Safari has the app's")
        app.buttons["sharingProbeDelete"].tap()
        safariShows(app, view: "form", saved: "none", "deleted in Safari")
        keep(app, "safari-deleted")
        closeSafari(app)
        XCTAssertTrue(appIsEmpty(app), "deleted in Safari, so deleted in the app")
        keep(app, "app-after-safari-delete")
        // Saved again in the app, then deleted there: gone from Safari.
        saveInApp(app, "30", "36", "app-again")
        openSafari(app)
        safariShows(app, view: "result", saved: "30/36", "Safari has the new ones")
        closeSafari(app)
        deleteInApp(app)
        XCTAssertTrue(appIsEmpty(app), "deleted in the app")
        openSafari(app)
        safariShows(app, view: "form", saved: "none", "deleted in the app, so deleted in Safari")
        keep(app, "safari-after-app-delete")
    }

    /// The most recent save wins, whichever side made it, and an older copy never comes back.
    func testTheMostRecentSaveWins() {
        let app = launch(["-myBody", "32/38"])
        XCTAssertTrue(appShows(app, "32", "38"), "saved in the app")
        openSafari(app)
        safariShows(app, view: "result", saved: "32/38", "Safari has the app's")
        app.buttons["sharingProbeSave3440"].tap()
        safariShows(app, view: "result", saved: "34/40", "a later save in Safari")
        closeSafari(app)
        XCTAssertTrue(appShows(app, "34", "40"), "Safari's later save replaced the app's")
        saveInApp(app, "30", "36", "app-later")
        openSafari(app)
        let shown = safariShows(app, view: "result", saved: "30/36", "the app's later save replaced Safari's 34/40")
        let before = loads(shown)
        XCTAssertGreaterThan(before, 0, "the popup has loaded: \(shown)")
        app.buttons["sharingProbeReopen"].tap()
        safariShows(app, view: "result", saved: "30/36", loads: before + 1, "opened again, nothing new: Safari's older 34/40 never comes back")
        closeSafari(app)
        XCTAssertTrue(appShows(app, "30", "36"), "and the app still has its own latest")
        keep(app, "most-recent-wins")
    }

    /// Phase 508 (SU-2; SWIM_UNDERWEAR_PLAN.md's open question for SU-2): the Phase 419 route carries waist and hips
    /// both ways, with the swimUnderwear flag on (a Debug launch, which the stand-in's popup is told too). The app's
    /// demo waist and hips reach Safari; Safari's own save with a waist and hips reaches the app's form. The stand-in's
    /// line names them after underbust and bust ("32/38/29/40.5").
    func testWaistAndHipsTravelBetweenTheAppAndSafari() {
        let app = launch(["-myBody", "32/38/29/40.5", "-swimUnderwear", "on"])
        XCTAssertTrue(appShows(app, "32", "38"), "saved in the app, with a waist and hips")
        openSafari(app)
        safariShows(app, view: "result", saved: "32/38/29/40.5", "Safari has the app's waist and hips")
        keep(app, "waist-hips-safari-has-them")
        let save = app.buttons["sharingProbeSaveWaistHips"]
        XCTAssertTrue(save.exists, "the stand-in's save with a waist and hips (the flag on)")
        save.tap()
        safariShows(app, view: "result", saved: "34/40/30/42", "saved in Safari with a waist and hips")
        closeSafari(app)
        XCTAssertTrue(appShows(app, "34", "40"), "back in the app, it has Safari's measurements")
        app.buttons["mySizesEdit"].tap()
        let waist = app.textFields["mySizesWaist"]
        let hips = app.textFields["mySizesHips"]
        XCTAssertTrue(waist.waitForExistence(timeout: 15), "the app's form, with its waist and hips")
        let has = { (field: XCUIElement, value: String) -> Bool in
            XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", value), object: field)], timeout: 15) == .completed
        }
        XCTAssertTrue(has(waist, "30"), "the app has Safari's waist: \(String(describing: waist.value))")
        XCTAssertTrue(has(hips, "42"), "and its hips: \(String(describing: hips.value))")
        keep(app, "waist-hips-app-has-them")
    }
}
