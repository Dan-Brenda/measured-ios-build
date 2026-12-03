// Phase 398: reads iOS's own words for the setup guide, in the simulator.
// It drives the Settings app to Measured Size's switch and its website
// permission, then Safari's page menu on a page, keeping a screenshot and the
// screen's accessibility tree at each step. The guide (SetupGuideView.swift)
// is checked against what this records whenever iOS changes its wording.
//
// It never runs on a pull request: it is skipped unless the test runner is
// given MEASURED_SAFARI_PROBE=1, which xcodebuild passes on from
// TEST_RUNNER_MEASURED_SAFARI_PROBE=1 (ios/README.md says how). It asserts
// nothing about the wording; it records it.

import XCTest

final class SafariWordingProbe: XCTestCase {
    private func keep(_ app: XCUIApplication, _ name: String) {
        // The whole screen (Phase 401): an app's own screenshot of a window
        // narrower than the iPad's screen comes back as a cropped strip.
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "\(name).png"
        shot.lifetime = .keepAlways
        add(shot)
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = "\(name).txt"
        tree.lifetime = .keepAlways
        add(tree)
    }

    /// Finds an element whose label is `label` (or contains it), scrolling up to `swipes` times.
    private func find(_ app: XCUIApplication, _ label: String, swipes: Int = 8) -> XCUIElement? {
        let exact = NSPredicate(format: "label == %@", label)
        let loose = NSPredicate(format: "label CONTAINS[c] %@", label)
        for _ in 0...swipes {
            for query in [app.cells, app.buttons, app.staticTexts, app.switches] {
                for predicate in [exact, loose] {
                    let hit = query.matching(predicate).firstMatch
                    if hit.exists && hit.isHittable { return hit }
                }
            }
            app.swipeUp()
        }
        return nil
    }

    @discardableResult
    private func tap(_ app: XCUIApplication, _ label: String, step: String) -> Bool {
        guard let hit = find(app, label) else {
            keep(app, "\(step)-not-found-\(label)")
            return false
        }
        hit.tap()
        sleep(1)
        keep(app, step)
        return true
    }

    func testRecordSettingsAndSafariWording() throws {
        guard ProcessInfo.processInfo.environment["MEASURED_SAFARI_PROBE"] == "1" else {
            throw XCTSkip("set TEST_RUNNER_MEASURED_SAFARI_PROBE=1 to record iOS's wording")
        }
        // Installed and launched once, so iOS knows the extension.
        let ours = XCUIApplication()
        ours.launch()
        sleep(2)

        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        settings.launch()
        sleep(2)
        keep(settings, "01-settings")
        if tap(settings, "Apps", step: "02-apps") {
            tap(settings, "Safari", step: "03-safari")
        } else {
            tap(settings, "Safari", step: "03-safari")
        }
        if tap(settings, "Extensions", step: "04-extensions") {
            if tap(settings, "Measured Size", step: "05-measured-size") {
                // The switch's own tap target is its right-hand end.
                let toggle = settings.switches["Allow Extension"].exists ? settings.switches["Allow Extension"] : settings.switches.firstMatch
                if toggle.exists && (toggle.value as? String) != "1" {
                    toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
                    sleep(2)
                }
                keep(settings, "06-allowed")
                // With the extension on, its website permissions (their rows and their choices).
                for label in ["All Websites", "Other Websites", "www.target.com", "target.com", "gap.com"] {
                    if let row = find(settings, label, swipes: 2) {
                        row.tap()
                        sleep(1)
                        keep(settings, "07-permission-\(label)")
                        settings.navigationBars.buttons.firstMatch.tap()
                        sleep(1)
                    }
                }
                keep(settings, "07-permissions-after")
            }
        }

        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        sleep(2)
        keep(safari, "08-safari")
        // A first-run card ("Highlights": Not Now, Turn On) can cover the menu.
        let notNow = safari.buttons["Not Now"]
        for (n, url) in ["https://www.target.com/", "https://measuredsize.com/"].enumerated() {
            XCUIDevice.shared.system.open(URL(string: url)!)
            sleep(8)
            if notNow.exists { notNow.tap(); sleep(1) }
            keep(safari, "\(n + 9)-page")
            // Measured Size itself (from the page menu on iPhone, the extensions
            // button on iPad), then whatever Safari asks.
            if openMeasuredSize(safari, step: "\(n + 9)") {
                keep(safari, "\(n + 9)-asked")
                // Whatever Safari offers: record every button, then allow this website only.
                let allows = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'allow'"))
                let offered = (0..<allows.count).map { allows.element(boundBy: $0) }.filter { $0.exists }.map { $0.label }
                let names = XCTAttachment(string: offered.joined(separator: "\n"))
                names.name = "\(n + 9)-allow-buttons.txt"
                names.lifetime = .keepAlways
                add(names)
                let choice = offered.first { $0.localizedCaseInsensitiveContains("always") && !$0.localizedCaseInsensitiveContains("every") }
                    ?? offered.first { !$0.localizedCaseInsensitiveContains("every") && !$0.localizedCaseInsensitiveContains("don") }
                if let choice {
                    safari.buttons[choice].firstMatch.tap()
                    sleep(4)
                    keep(safari, "\(n + 9)-after-allow")
                }
            }
            let done = safari.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'Done'")).firstMatch
            if done.exists && done.isHittable { done.tap() } else { safari.swipeDown() }
            sleep(1)
        }
        keep(safari, "12-after")
    }

    /// Taps Measured Size where Safari lists it, recording each menu on the way:
    /// the page menu (iPhone: "Page Menu" at the left of the address bar, its
    /// Measured Size row); the extensions button at the right of the search
    /// field (iPad, labelled "Manage Extensions"; Apple's iPad User Guide for
    /// iPadOS 26 names it so); and the page menu's More. Returns whether it tapped it.
    @discardableResult
    private func openMeasuredSize(_ safari: XCUIApplication, step: String) -> Bool {
        let row = { () -> XCUIElement? in
            for query in [safari.cells, safari.menuItems, safari.buttons] {
                let hit = query.matching(NSPredicate(format: "label BEGINSWITH 'Measured Size'")).firstMatch
                if hit.exists && hit.isHittable && hit.frame.height < 90 { return hit }
            }
            return nil
        }
        let notNow = safari.buttons["Not Now"]
        let routes: [(String, [String])] = [
            ("ext", ["Manage Extensions"]),
            ("menu", ["Page Menu"]),
            ("more", ["Page Menu", "More"]),
        ]
        for (name, path) in routes {
            var reached = true
            for label in path {
                // The extensions button itself, not the menu row of the same name.
                let hits = safari.buttons.matching(NSPredicate(format: "label == %@", label))
                let candidates = (0..<hits.count).map { hits.element(boundBy: $0) }.filter { $0.exists && $0.isHittable }
                let button = label == "Manage Extensions" ? candidates.first { $0.frame.minY < 140 } : candidates.first
                guard let button else { reached = false; break }
                button.tap()
                sleep(2)
                if notNow.exists { notNow.tap(); sleep(1) }
            }
            keep(safari, "\(step)-\(name)\(reached ? "" : "-not-found")")
            if reached, let hit = row() {
                hit.tap()
                sleep(3)
                return true
            }
            // Close whatever opened before the next route.
            if reached { safari.coordinate(withNormalizedOffset: CGVector(dx: 0.05, dy: 0.95)).tap(); sleep(1) }
        }
        return false
    }

    // Phase 401: on iPad, how Safari shows the extension's popup, and how the
    // app reads, full screen (upright and on its side) and in a narrow window.
    // WebKit presents an extension's popup as a popover sized to its content
    // when the window is a regular width, and as a sheet when it is compact
    // (WebExtensionActionCocoa.mm, adaptivePresentationStyleForPresentationController);
    // this records what Safari itself does. Runs after the wording probe (the
    // names sort that way), which has switched the extension on.

    private var probing: Bool { ProcessInfo.processInfo.environment["MEASURED_SAFARI_PROBE"] == "1" }
    private static let listing = "https://www.target.com/p/maidenform-self-expressions-women-39-s-stay-put-detachable-bra-se6990-beige-36dd/-/A-51440048"

    private func screen(_ name: String, _ note: String = "") {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "\(name).png"
        shot.lifetime = .keepAlways
        add(shot)
        if !note.isEmpty {
            let text = XCTAttachment(string: note)
            text.name = "\(name)-frames.txt"
            text.lifetime = .keepAlways
            add(text)
        }
    }

    /// Opens Measured Size where Safari lists it and records where the popup sits.
    private func recordPopup(_ safari: XCUIApplication, _ name: String) {
        guard openMeasuredSize(safari, step: name) else {
            screen("\(name)-not-opened")
            return
        }
        sleep(1)
        let popup = safari.webViews.matching(NSPredicate(format: "label == 'Measured Size'")).firstMatch
        let window = safari.windows.firstMatch
        let fields = popup.exists ? (0..<popup.textFields.count).map { popup.textFields.element(boundBy: $0).frame } : []
        let heading = popup.staticTexts["Measured Size"].firstMatch
        let note = [
            "orientation \(XCUIDevice.shared.orientation.rawValue)",
            "window \(window.frame)",
            "popup \(popup.exists ? String(describing: popup.frame) : "not found")",
            "heading \(heading.exists ? String(describing: heading.frame) : "not found")",
            "fields \(fields.map { String(describing: $0) }.joined(separator: " "))",
            "Done button \(safari.buttons["Done"].exists)",
        ].joined(separator: "\n")
        screen(name, note)
        keep(safari, "\(name)-tree")
        // Her measurements, a demo body, once: the card's other state.
        if popup.exists && popup.textFields.count >= 2 && name.hasSuffix("portrait") {
            // Phase 411: typed once each field has keyboard focus (WebFieldTyping.swift).
            popup.textFields.element(boundBy: 0).tapAndType("32", in: safari)
            popup.textFields.element(boundBy: 1).tapAndType("38", in: safari)
            screen("\(name)-typing")
            let save = popup.buttons["Save measurements"]
            if save.exists { save.tap(); sleep(3) }
            screen("\(name)-saved")
        }
        // Close it: Done on a sheet, a tap beside it on a popover.
        if safari.buttons["Done"].exists {
            safari.buttons["Done"].firstMatch.tap()
        } else {
            window.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.92)).tap()
        }
        sleep(2)
    }

    /// Drags a window's bottom-right corner left until it is `width` points wide.
    private func narrow(_ app: XCUIApplication, to width: CGFloat, _ name: String) {
        let window = app.windows.firstMatch
        let before = window.frame
        let corner = window.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 1)).withOffset(CGVector(dx: -4, dy: -4))
        corner.press(forDuration: 0.8, thenDragTo: corner.withOffset(CGVector(dx: -(before.width - width), dy: 0)))
        sleep(3)
        screen(name, "before \(before)\nafter \(app.windows.firstMatch.frame)")
    }

    func testWindowsAndPopupOnIPad() throws {
        guard probing else { throw XCTSkip("set TEST_RUNNER_MEASURED_SAFARI_PROBE=1 to record the iPad's windows and popup") }
        guard UIDevice.current.userInterfaceIdiom == .pad else { throw XCTSkip("iPad only") }
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCUIDevice.shared.orientation = .portrait
        safari.launch()
        XCUIDevice.shared.system.open(URL(string: "https://measuredsize.com/")!)
        sleep(8)
        if safari.buttons["Not Now"].exists { safari.buttons["Not Now"].tap(); sleep(1) }
        recordPopup(safari, "20-popup-portrait")
        recordPopup(safari, "21-popup-portrait-saved")
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(3)
        recordPopup(safari, "22-popup-landscape")
        // A real listing (Phase 397's usual Target one), the demo body saved above.
        XCUIDevice.shared.system.open(URL(string: Self.listing)!)
        sleep(12)
        recordPopup(safari, "23-popup-listing-landscape")
        XCUIDevice.shared.orientation = .portrait
        sleep(2)

        // The app, full screen, on its side.
        let ours = XCUIApplication()
        for tab in ["setup", "calculator", "about"] {
            ours.launchArguments = ["-tab", tab]
            ours.launch()
            XCUIDevice.shared.orientation = .landscapeLeft
            sleep(3)
            screen("30-app-landscape-\(tab)")
            XCUIDevice.shared.orientation = .portrait
            sleep(2)
        }

        // Windowed apps (iPadOS 26), so a window can be made narrow, as in Split View or Slide Over.
        let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
        settings.terminate()
        settings.launch()
        sleep(2)
        if tap(settings, "Multitasking & Gestures", step: "40-multitasking") {
            tap(settings, "Windowed Apps", step: "41-windowed")
        }
        safari.launch()
        sleep(3)
        screen("42-safari-windowed", "window \(safari.windows.firstMatch.frame)")
        recordPopup(safari, "43-popup-windowed")
        for width: CGFloat in [500, 400] {
            narrow(safari, to: width, "44-safari-\(Int(width))")
            recordPopup(safari, "45-popup-narrow-\(Int(width))")
        }
        recordPopup(safari, "46-popup-listing-narrow")
        for tab in ["setup", "calculator", "about"] {
            ours.launchArguments = ["-tab", tab]
            ours.launch()
            sleep(2)
            narrow(ours, to: 400, "50-app-narrow-\(tab)")
        }
    }
}
