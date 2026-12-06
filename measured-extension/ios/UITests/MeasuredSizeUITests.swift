// Phase 398: the app, driven in the simulator on every pull request
// (.github/workflows/ios.yml). Each test keeps a screenshot of what it saw, in
// the run's result bundle, for the listing's screenshot list and for review.
// Phase 406: the guide's steps and pictures, and longer first waits (an iPad
// simulator still starting made the first two iPad tests time out once).

import XCTest

final class MeasuredSizeUITests: XCTestCase {
    override func setUp() {
        continueAfterFailure = false
    }

    private func launch(tab: String, _ extra: [String] = []) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab] + extra
        app.launch()
        // Phase 406: a simulator still busy after starting (Phase 404's run
        // 37964607596, the first two iPad tests) can take this long to draw
        // the app's first screen; every check below still waits for its own.
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    /// Phase 401: the tests run on an iPhone and an iPad; each screenshot names its device.
    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-\(name)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    /// Phase 406: the guide's pictures, by the name each step shows (ios/guide/<device>-<name>.webp).
    static let pictures = ["extensions", "allow-extension", "gap", "gap-allow", "back", "target", "target-allow",
                           "listing", "menu-button", "menu", "asked", "asked-again", "form", "typed", "card", "show-me",
                           "shop-tab", "shop-stores", "shop-page", "shop-your-size", "shop-card", "shop-show-me", "shop-stores-button", "shop-banner", "shop-open-in-safari"]
    /// iOS 18 to 26.1 go through Settings themselves: four more pictures.
    static let olderPictures = ["settings", "settings-apps", "apps-safari", "safari-extensions"]
    static let sections = ["Switch it on in Safari", "Allow it on two stores", "See your size in Safari", "Shopping inside the app"]

    /// Scrolls the guide from top to bottom, collecting each step's words and each picture shown.
    private func walkGuide(_ app: XCUIApplication) -> (steps: [String], pictures: Set<String>, sections: [String]) {
        var steps: [String] = []
        var pictures = Set<String>()
        var sections: [String] = []
        for _ in 0..<80 {
            for step in app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Step '")).allElementsBoundByIndex where step.isHittable && !steps.contains(step.label) {
                steps.append(step.label)
            }
            for picture in app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'guidePicture-'")).allElementsBoundByIndex where picture.isHittable {
                pictures.insert(String(picture.identifier.dropFirst("guidePicture-".count)))
            }
            for title in Self.sections where !sections.contains(title) && app.staticTexts[title].isHittable {
                sections.append(title)
            }
            if app.staticTexts["No listing to hand?"].isHittable { break }
            app.swipeUp()
        }
        return (steps, pictures, sections)
    }

    func testSetupGuideShowsEveryStep() {
        let app = launch(tab: "setup")
        XCTAssertTrue(app.staticTexts["Set up the Safari extension"].waitForExistence(timeout: 30))
        keep(app, "setup-top")
        // iOS 26.2 and later (the simulators are 26.5): the app opens Safari's settings itself.
        let button = app.buttons["guideButton-safari-settings"]
        XCTAssertTrue(button.waitForExistence(timeout: 10), "step 1 is the Safari settings button")
        var tries = 0
        while !button.isHittable && tries < 4 { app.swipeUp(); tries += 1 }
        keep(app, "setup-button")
        let walked = walkGuide(app)
        XCTAssertEqual(walked.sections, Self.sections, "the four parts, in order")
        XCTAssertEqual(walked.steps.count, 26, "3 + 5 + 9 + 9 steps (Phase 421: Show me on the page twice, and Stores): \(walked.steps)")
        XCTAssertEqual(walked.steps.first, "Step 1: Tap \u{201C}Safari settings\u{201D}.")
        XCTAssertEqual(walked.pictures, Set(Self.pictures), "every step's picture loaded from Guide/")
        keep(app, "setup-end")
    }

    /// Phase 406: on iOS 18 to 26.1 the steps go through Settings, with their own pictures.
    func testSetupGuideOlderSteps() {
        let app = launch(tab: "setup", ["-guideSettingsPath"])
        XCTAssertTrue(app.staticTexts["Set up the Safari extension"].waitForExistence(timeout: 30))
        XCTAssertFalse(app.buttons["guideButton-safari-settings"].exists, "no Safari settings button")
        let walked = walkGuide(app)
        XCTAssertEqual(walked.steps.count, 29, "6 + 5 + 9 + 9 steps: \(walked.steps)")
        let apps = device == "ipad" ? "Tap \u{201C}Apps\u{201D}, in the list on the left." : "Scroll down and tap \u{201C}Apps\u{201D}."
        XCTAssertEqual(Array(walked.steps.prefix(6)), ["Step 1: Open the Settings app.", "Step 2: \(apps)", "Step 3: Scroll down and tap \u{201C}Safari\u{201D}.",
                                                       "Step 4: Scroll down and tap \u{201C}Extensions\u{201D}.", "Step 5: Tap \u{201C}Measured Size\u{201D}.", "Step 6: Turn on \u{201C}Allow Extension\u{201D}."])
        XCTAssertEqual(walked.pictures, Set(Self.pictures + Self.olderPictures))
    }

    /// Phase 406: where "Safari settings" takes her. iOS opens Settings and
    /// moves to Safari's extensions (Phase 400's question 5); this records
    /// where it has got to after 20 s, for the guide's second step.
    func testSafariSettingsButtonOpensSettings() {
        let app = launch(tab: "setup")
        let button = app.buttons["guideButton-safari-settings"]
        XCTAssertTrue(button.waitForExistence(timeout: 30))
        var tries = 0
        while !button.isHittable && tries < 4 { app.swipeUp(); tries += 1 }
        button.tap()
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        XCTAssertTrue(settings.wait(for: .runningForeground, timeout: 20), "Settings opened")
        let ours = settings.cells.matching(NSPredicate(format: "label BEGINSWITH 'Measured Size'")).firstMatch
        let landed = ours.waitForExistence(timeout: 20)
        let bars = settings.navigationBars.allElementsBoundByIndex.map { $0.identifier }
        let note = XCTAttachment(string: "Measured Size row shown: \(landed); navigation bars: \(bars)")
        note.name = "\(device)-safari-settings-landed.txt"
        note.lifetime = .keepAlways
        add(note)
        keep(settings, "safari-settings-landed")
        settings.terminate()
    }

    /// Phase 415: the calculator folded into "Update measurements". The same
    /// engine, offline: 31.5 and 36 inches is 32D on Home (release/calculator.test.js
    /// gives the same), and My sizes has her sister sizes at each brand.
    func testUpdateMeasurementsAnswersOffline() {
        let app = launch(tab: "home", ["-myNoData", "-shopOffline"])
        let update = app.buttons["homeUpdate"]
        XCTAssertTrue(update.waitForExistence(timeout: 30), "Home offers to add her measurements")
        update.tap()
        let underbust = app.textFields["mySizesUnderbust"]
        XCTAssertTrue(underbust.waitForExistence(timeout: 15), "Update measurements")
        keep(app, "update-measurements-empty")
        underbust.tap()
        underbust.typeText("31.5")
        app.textFields["mySizesBust"].tap()
        app.textFields["mySizesBust"].typeText("36")
        // Phase 520: with the flag on (as 1.1.0 ships) the waist and hips boxes follow bust, and the last of them, hips, is
        // where the form scrolls to its footer (Phase 508's rule; bust brings waist into reach): the button is checked there.
        let hips = app.textFields["mySizesHips"]
        XCTAssertTrue(hips.waitForExistence(timeout: 10), "the hips box, the form's last with the flag on")
        hips.tap()
        // Dan, at the merge: on Update measurements too, the big button sits above the keyboard and its bar.
        assertClearOfKeyboard(app, app.buttons["mySizesSave"].firstMatch, "Update measurements' Save measurements")
        keep(app, "update-measurements-typed")
        app.buttons["mySizesSaveBar"].tap()
        let size = app.staticTexts["homeYourSize"]
        XCTAssertTrue(size.waitForExistence(timeout: 60), "her size on Home")
        // Phase 520 (the 1.1.0 audit, F10.1): Home as 1.1.0 ships it, the flag on: "Your Measured Size" (RULEBOOK 512.1).
        XCTAssertEqual(size.label, "Your Measured Size, 32D")
        keep(app, "home-answer")
    }

    func testAboutHasTheLinks() {
        let app = launch(tab: "about")
        for label in ["How to use", "How it works", "Privacy policy", "Terms of use", "support@measuredsize.com"] { // Phase 406: How to use
            let link = app.buttons.containing(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
            var tries = 0
            while !link.exists && tries < 4 { app.swipeUp(); tries += 1 }
            XCTAssertTrue(link.exists, "About links to \(label)")
        }
        keep(app, "about")
    }

    /// Phase 401: on iPad, every tab upright and on its side. The iPhone app
    /// stays upright, so this runs on the iPad only.
    func testEveryTabOnIPadUprightAndOnItsSide() throws {
        guard UIDevice.current.userInterfaceIdiom == .pad else { throw XCTSkip("the iPhone app is upright only") }
        defer { XCUIDevice.shared.orientation = .portrait }
        for orientation in [UIDeviceOrientation.portrait, .landscapeLeft] {
            XCUIDevice.shared.orientation = orientation
            let side = orientation == .portrait ? "upright" : "on-its-side"
            for tab in ["home", "shop", "mysizes", "about", "setup"] { // Phase 400 added the Shop tab, Phase 410 My sizes; Phase 412: Shop first, the guide under About; Phase 415: Home first, the calculator folded in
                // Phase 410: My sizes with a demo body, in memory only (MySizesProbe.swift).
                let app = launch(tab: tab, tab == "mysizes" || tab == "home" ? ["-myBody", "32/38"] : [])
                let window = app.windows.firstMatch
                XCTAssertTrue(window.waitForExistence(timeout: 10))
                let anchor: XCUIElement
                switch tab {
                case "setup": anchor = app.staticTexts["Set up the Safari extension"]
                case "home": anchor = app.staticTexts["homeYourSize"]
                // Phase 502: the top of the Shop tab is the "Where it works" band (the old header is gone).
                case "shop": anchor = app.descendants(matching: .any).matching(identifier: "shopBand").firstMatch
                case "mysizes": anchor = app.staticTexts["mySizesYourSize"]
                // Phase 502: About's Where it works line (its new second section put "How it works" below the window on its side).
                default: anchor = app.descendants(matching: .any).matching(identifier: "aboutWhereItWorks").firstMatch
                }
                XCTAssertTrue(anchor.waitForExistence(timeout: tab == "mysizes" || tab == "home" ? 60 : 15), "\(tab) shows its content \(side)")
                XCTAssertTrue(anchor.isHittable, "\(tab)'s content is on screen \(side)")
                XCTAssertTrue(window.frame.contains(anchor.frame), "\(tab)'s content is inside the window \(side)")
                keep(app, "\(tab)-\(side)")
            }
        }
    }
}
