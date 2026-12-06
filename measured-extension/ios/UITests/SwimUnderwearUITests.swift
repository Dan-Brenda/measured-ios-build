// Phase 513 (SU-10 and SU-11; Dan's brief docs/archive/PHASE_NEXT_SU10_SU11_APP_SCANNER.md): the app's swim and underwear
// parts, with the swimUnderwear flag on by the Debug launch argument (-swimUnderwear on; a Release build has none), and one
// pass that the flag-off app shows none of them. Demo bodies only; no store is reached (-shopOffline, the saved Amazon page).
//
//   Home's tab card (Bra, Swim, Underwear), its ⓘ, her last tab kept with her stores, and a size that needs her hips asking
//   in place; the Fit guides row and its sheet; the waist and hips drawings in Update measurements; the Shop tab's
//   "Shopping for" tiles and a store opened at its swim page; My sizes' Swim and Underwear; Saved's kinds; the Shop tab's
//   card with no heading and Save and "Saved" on one line; the scanner's "What are you holding?", a Beta answer with its
//   chip and "Report a wrong answer", "Add your hips to size this" in the sheet, and the bra scanner as before.
//
// Element lookups follow the passing tests': elements by identifier through descendants(matching: .any) (AppFeaturesUITests'
// element()), buttons by identifier (ScanUITests' barButton()), the card's own elements through app.webViews
// (SavedBrasUITests.testSaveOnTheShopCard), so no query meets the saved store page's own (fixture-elements.js --check).

import XCTest

final class SwimUnderwearUITests: XCTestCase {
    private static let flagOn = ["-swimUnderwear", "on"]
    /// Phase 520 (the 1.1.0 audit, F10.1): since the flip the source's flag is on, so the flag-off pass says so itself.
    private static let flagOff = ["-swimUnderwear", "off"]
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
    private static let looks: [(name: String, args: [String])] = [("default", []), ("largest", largest)]
    private static let fixture = "amazon-B00DS4V7HU"
    /// RULEBOOK 512.1, word for word.
    private static let info = "Your Measured Size comes from your measurements. On each listing, Measured Size translates it into that brand's size, so the label can change."

    override func setUp() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String], tab: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab, "-welcomed"] + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-su10-\(name)"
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

    /// Nothing carries the identifier, counted every half second (AppFeaturesUITests' gone()).
    private func gone(_ app: XCUIApplication, _ id: String, timeout: TimeInterval) -> Bool {
        let matches = app.descendants(matching: .any).matching(identifier: id)
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if matches.count == 0 { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < deadline
        return matches.count == 0
    }

    /// On screen, hittable, and in the same place twice, half a second apart (a sheet moving with the keyboard).
    private func settled(_ target: XCUIElement, timeout: TimeInterval = 10) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            guard target.exists && target.isHittable else { Thread.sleep(forTimeInterval: 0.5); continue }
            let before = target.frame
            Thread.sleep(forTimeInterval: 0.5)
            if target.exists && target.isHittable && target.frame == before { return true }
        }
        return false
    }

    /// Made by the List, with short drags that don't fling (a fling can carry a tall row past the screen, and the List
    /// lets it go again): up to twelve, a quarter of the screen each, up (or down) (the pre-run audit of run 2).
    private func nudge(_ app: XCUIApplication, to target: XCUIElement, up: Bool = true, hittable: Bool = false) {
        var tries = 0
        let from = CGVector(dx: 0.5, dy: up ? 0.65 : 0.4)
        let to = CGVector(dx: 0.5, dy: up ? 0.4 : 0.65)
        while !(target.exists && (!hittable || target.isHittable)) && tries < 12 {
            app.coordinate(withNormalizedOffset: from).press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: to))
            tries += 1
        }
    }

    /// On screen and tappable, swiping up (or down) up to twelve times (AppFeaturesUITests' reveal()).
    private func reveal(_ app: XCUIApplication, _ target: XCUIElement, up: Bool = true) {
        var tries = 0
        while !(target.exists && target.isHittable) && tries < 12 {
            if up { app.swipeUp() } else { app.swipeDown() }
            tries += 1
        }
    }

    // MARK: Home's tab card (RULEBOOK 512.1, 512.11; Dan's home-sizes.png)

    /// Bra, Swim and Underwear inside one card; the label "Your Measured Size(s)" with its ⓘ on every tab; Dan's words
    /// behind the ⓘ; Swim's Top and Bottom; "Your measurements ›"; at the default text and the largest, light and dark.
    func testHomeTabCard() {
        for look in Self.looks {
            for appearance in ["light", "dark"] {
                let app = launch(["-myBody", "32/38/29/40.5", "-shopOffline", "-appearance", appearance] + Self.flagOn + look.args, tab: "home")
                let size = app.staticTexts["homeYourSize"]
                XCTAssertTrue(size.waitForExistence(timeout: 60), "Home, the Bra tab (\(look.name), \(appearance))")
                XCTAssertTrue(size.label.hasPrefix("Your Measured Size, "), "the label over her size: \(size.label)")
                XCTAssertTrue(element(app, "homeSizeTabs").exists, "the card's three tabs")
                XCTAssertEqual(app.buttons["homeSizeTab-bra"].label, "Bra")
                XCTAssertEqual(app.buttons["homeSizeTab-swim"].label, "Swim")
                XCTAssertEqual(app.buttons["homeSizeTab-underwear"].label, "Underwear")
                XCTAssertEqual(app.buttons["homeSizeInfo"].label, "About your Measured Size", "the ⓘ's VoiceOver name")
                XCTAssertEqual(app.buttons["homeUpdate"].label, "Your measurements", "\"Your measurements ›\" in place of Update measurements")
                XCTAssertTrue(gone(app, "homeMeasured", timeout: 1), "her measurements are behind the link, not on the card")
                XCTAssertTrue(gone(app, "homeShortLine", timeout: 1) && gone(app, "homeSizeMore", timeout: 1), "no hedge beside her size (512.2; ANSWERS_513_RUN.md)")
                XCTAssertTrue(gone(app, "homeAddWaistHips", timeout: 1), "no SU-2 row on Home")
                keep(app, "home-bra-\(look.name)-\(appearance)")
                app.buttons["homeSizeTab-swim"].tap()
                let top = element(app, "homeSwimTop")
                XCTAssertTrue(top.waitForExistence(timeout: 10), "Swim: Top")
                XCTAssertTrue(top.label.hasPrefix("Top, "), top.label)
                XCTAssertTrue(element(app, "homeSwimBottom").label.hasPrefix("Bottom, "), element(app, "homeSwimBottom").label)
                XCTAssertTrue(element(app, "homeSizeInfo").exists, "the ⓘ on the Swim tab too")
                keep(app, "home-swim-\(look.name)-\(appearance)")
                app.buttons["homeSizeTab-underwear"].tap()
                XCTAssertTrue(element(app, "homeUnderwearSize").waitForExistence(timeout: 10), "Underwear: her size")
                XCTAssertTrue(element(app, "homeUnderwearSize").label.hasPrefix("Your Measured Size, "), element(app, "homeUnderwearSize").label)
                keep(app, "home-underwear-\(look.name)-\(appearance)")
                app.buttons["homeSizeInfo"].tap()
                let words = element(app, "homeSizeInfoText")
                XCTAssertTrue(words.waitForExistence(timeout: 10), "the ⓘ opens its words")
                XCTAssertEqual(words.label, Self.info, "Dan's words, word for word")
                keep(app, "home-info-\(look.name)-\(appearance)")
                app.terminate()
            }
        }
    }

    /// Her last tab is kept with her stores (ShopPlaces, a test launch keeping it in memory only): a record saying Underwear
    /// opens Home on Underwear; a tab she picks is the picked one.
    func testHomeRemembersHerLastTab() {
        let places = #"{"welcomed":true,"homeSizeTab":"underwear"}"#
        let app = launch(["-myBody", "32/38/29/40.5", "-shopOffline", "-shopPlaces", places] + Self.flagOn, tab: "home")
        XCTAssertTrue(element(app, "homeUnderwearSize").waitForExistence(timeout: 60), "Home opens on the tab she picked last")
        XCTAssertTrue(app.buttons["homeSizeTab-underwear"].isSelected, "Underwear is the picked tab")
        XCTAssertFalse(app.buttons["homeSizeTab-bra"].isSelected)
        app.buttons["homeSizeTab-swim"].tap()
        XCTAssertTrue(element(app, "homeSwimTop").waitForExistence(timeout: 10), "Swim")
        XCTAssertTrue(app.buttons["homeSizeTab-swim"].isSelected, "Swim is the picked tab")
        XCTAssertTrue(gone(app, "homeUnderwearSize", timeout: 5), "one tab at a time")
        keep(app, "home-remembers-swim")
    }

    /// A size that needs a measurement she hasn't saved asks in place (512.11), on Swim and on Underwear.
    func testAMissingMeasurementAsksInPlace() {
        let app = launch(["-myBody", "32/38", "-shopOffline"] + Self.flagOn, tab: "home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
        app.buttons["homeSizeTab-swim"].tap()
        XCTAssertTrue(element(app, "homeSwimTop").waitForExistence(timeout: 10), "Swim's Top still shows (by her bust)")
        let ask = element(app, "homeAddHips")
        XCTAssertTrue(ask.waitForExistence(timeout: 10), "Swim asks for her hips")
        XCTAssertEqual(ask.label, "Add your hips")
        XCTAssertEqual(ask.value as? String, "Swim bottoms are sized by your hips.")
        XCTAssertTrue(gone(app, "homeSwimBottom", timeout: 1), "no Bottom without her hips")
        keep(app, "home-swim-asks")
        app.buttons["homeSizeTab-underwear"].tap()
        XCTAssertTrue(wait(element(app, "homeAddHips"), "value == %@", "Underwear is sized by your hips.", timeout: 10), "Underwear asks for her hips")
        XCTAssertTrue(gone(app, "homeUnderwearSize", timeout: 1))
        keep(app, "home-underwear-asks")
        element(app, "homeAddHips").tap()
        XCTAssertTrue(element(app, "mySizesOptionalHeading").waitForExistence(timeout: 15), "it opens Update measurements at waist and hips")
    }

    // MARK: Fit guides (Dan's fit-guides.png)

    /// One "Fit guides" row under the jobs, in place of the two tiles; its sheet lists both guides, and each row opens its
    /// guide as the tiles did; Done closes it. Phase 523, Stage 2 (Dan, 2026-11-27): the bra guide is "How should a bra
    /// fit?", and the swim and underwear guides are under it, each opening its own guide; in dark mode, Dan's.
    func testFitGuidesRowAndSheet() {
        for look in Self.looks {
            let app = launch(["-myBody", "32/38/29/40.5", "-shopOffline", "-appearance", "dark"] + Self.flagOn + look.args, tab: "home")
            XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home (\(look.name))")
            let row = element(app, "homeFitGuides")
            reveal(app, row)
            XCTAssertTrue(row.exists && row.isHittable, "the Fit guides row (\(look.name))")
            XCTAssertEqual(row.label, "Fit guides")
            XCTAssertEqual(row.value as? String, "How it should fit, your breast shape")
            XCTAssertTrue(gone(app, "homeFitGuide", timeout: 1) && gone(app, "homeShapeGuide", timeout: 1), "not the two tiles")
            XCTAssertGreaterThan(row.frame.minY, element(app, "homeEveryBrand").frame.maxY - 1, "under the job cards")
            keep(app, "home-fit-guides-row-\(look.name)")
            row.tap()
            let sheet = element(app, "fitGuidesSheet")
            XCTAssertTrue(sheet.waitForExistence(timeout: 10), "the sheet (\(look.name))")
            // Phase 520 (Dan's answer 3, 2026-11-24): at the largest text the sheet opens at full height (it opened at
            // half, its guides below its line: Phase 520's screens), so its heading sits at the top of the screen.
            if look.name == "largest" {
                let done = app.buttons["fitGuidesDone"]
                XCTAssertTrue(done.waitForExistence(timeout: 5), "the sheet's Done (largest)")
                usleep(800_000)
                let window = app.windows.firstMatch.frame
                // On the iPad a sheet is a form sheet in the screen's middle (run 2: full height from 357 of 1376, the
                // guides sheet at half from 642), so its Done is checked in the top 40% there; on an iPhone, the top fifth.
                let topShare: CGFloat = UIDevice.current.userInterfaceIdiom == .pad ? 0.4 : 0.2
                XCTAssertLessThan(done.frame.minY, window.minY + window.height * topShare, "the sheet at full height at the largest text (its Done at \(Int(done.frame.minY)) of \(Int(window.height)))")
            }
            XCTAssertEqual(element(app, "fitGuidesRowFit").label, "How should a bra fit?")
            XCTAssertEqual(element(app, "fitGuidesRowFit").value as? String, "Band, cups, straps and wire, checked in the mirror")
            // Phase 523, Stage 2 (RULEBOOK 523.11, G2, G14, G24, G25): the two new guides, under the bra's.
            XCTAssertEqual(element(app, "fitGuidesRow-swim").label, "How should swim fit?")
            XCTAssertEqual(element(app, "fitGuidesRow-swim").value as? String, "Straps, top and bottoms, checked as you move")
            XCTAssertEqual(element(app, "fitGuidesRow-underwear").label, "How should underwear fit?")
            XCTAssertEqual(element(app, "fitGuidesRow-underwear").value as? String, "Waistband, legs and seat, checked as you wear them")
            XCTAssertGreaterThan(element(app, "fitGuidesRow-swim").frame.minY, element(app, "fitGuidesRowFit").frame.minY, "under the bra's")
            XCTAssertGreaterThan(element(app, "fitGuidesRow-underwear").frame.minY, element(app, "fitGuidesRow-swim").frame.minY, "then underwear")
            XCTAssertGreaterThan(element(app, "fitGuidesRowShape").frame.minY, element(app, "fitGuidesRow-underwear").frame.minY, "the shape guide last")
            XCTAssertEqual(element(app, "fitGuidesRowShape").label, "Breast shape guide")
            XCTAssertEqual(element(app, "fitGuidesRowShape").value as? String, "Find your shape and the styles that suit it")
            XCTAssertTrue(app.descendants(matching: .any)["What a good fit looks like, and how your shape changes what to pick."].exists, "the sheet's line")
            keep(app, "fit-guides-sheet-\(look.name)")
            reveal(app, element(app, "fitGuidesRowFit"))
            element(app, "fitGuidesRowFit").tap()
            XCTAssertTrue(element(app, "fitGuide").waitForExistence(timeout: 15), "How should a bra fit?, opened on Home")
            keep(app, "fit-guide-from-sheet-\(look.name)")
            app.navigationBars.buttons.firstMatch.tap()
            XCTAssertTrue(row.waitForExistence(timeout: 15), "back on Home")
            reveal(app, row)
            row.tap()
            XCTAssertTrue(element(app, "fitGuidesRowShape").waitForExistence(timeout: 10))
            reveal(app, element(app, "fitGuidesRowShape"))
            element(app, "fitGuidesRowShape").tap()
            XCTAssertTrue(element(app, "shapeGuide").waitForExistence(timeout: 15), "the Breast shape guide, opened on Home")
            app.navigationBars.buttons.firstMatch.tap()
            // Phase 523, Stage 2: each new guide opens from the sheet, with its own lines and no doctor's line.
            for (key, intro) in [("swim", "These signs show how this swimsuit is working on you."), ("underwear", "These signs show how this pair is working on you.")] {
                XCTAssertTrue(row.waitForExistence(timeout: 15), "back on Home")
                reveal(app, row)
                row.tap()
                let guideRow = element(app, "fitGuidesRow-\(key)")
                XCTAssertTrue(guideRow.waitForExistence(timeout: 10), "the \(key) row")
                reveal(app, guideRow)
                guideRow.tap()
                XCTAssertTrue(element(app, "fitGuide-\(key)").waitForExistence(timeout: 15), "How should \(key) fit?, opened on Home (\(look.name))")
                XCTAssertEqual(element(app, "fitIntro-\(key)").label, intro)
                XCTAssertFalse(app.descendants(matching: .any)["fitDoctor"].exists, "no doctor's line")
                keep(app, "fit-guide-\(key)-\(look.name)")
                let last = element(app, "fitLastLine-\(key)")
                reveal(app, last)
                XCTAssertTrue(last.exists, "its last line, at the end")
                keep(app, "fit-guide-\(key)-end-\(look.name)")
                app.navigationBars.buttons.firstMatch.tap()
            }
            XCTAssertTrue(row.waitForExistence(timeout: 15))
            reveal(app, row)
            row.tap()
            XCTAssertTrue(app.buttons["fitGuidesDone"].waitForExistence(timeout: 10), "Done")
            app.buttons["fitGuidesDone"].tap()
            XCTAssertTrue(gone(app, "fitGuidesSheet", timeout: 10), "Done closes it")
            app.terminate()
        }
    }

    // MARK: The measurements form's drawings (Dan, 2026-11-17)

    /// Waist and hips each have the drawing of where the tape goes, as underbust's and bust's: the same 84-point drawing
    /// beside the box (above it at the largest text). The drawings are hidden from VoiceOver, as underbust's and bust's
    /// are, so the test reads where the box sits in its entry, which only the drawing moves; the pictures show them.
    func testWaistAndHipsDrawings() {
        for look in Self.looks {
            let app = launch(["-myBody", "32/38/29/40.5", "-shopOffline"] + Self.flagOn + look.args, tab: "home")
            XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home (\(look.name))")
            app.buttons["homeUpdate"].tap()
            XCTAssertTrue(app.textFields["mySizesUnderbust"].waitForExistence(timeout: 15), "Update measurements")
            for key in ["waist", "hips"] {
                let entry = element(app, "mySizesEntry-\(key)")
                let box = app.textFields[key == "waist" ? "mySizesWaist" : "mySizesHips"]
                reveal(app, box)
                XCTAssertTrue(entry.exists && box.exists, "\(key)'s entry and box (\(look.name))")
                if look.name == "largest" {
                    XCTAssertGreaterThan(box.frame.minY - entry.frame.minY, 84, "\(key)'s drawing above its words and box at the largest text")
                } else {
                    XCTAssertGreaterThan(box.frame.minX - entry.frame.minX, 84, "\(key)'s drawing beside its words and box")
                }
                let window = app.windows.firstMatch.frame
                XCTAssertTrue(entry.frame.minX >= window.minX && entry.frame.maxX <= window.maxX, "\(key)'s entry whole across the screen (\(look.name))")
                keep(app, "form-\(key)-drawing-\(look.name)")
            }
            app.terminate()
        }
    }

    // MARK: The Shop tab (RULEBOOK 497.4)

    /// "Shopping for": Bras, Swim and Underwear first; Swim's list holds the stores that sell swim, and a store opens at
    /// its swim page (here its search: no live store in a test).
    func testShoppingForTilesAndStores() {
        let app = launch(["-shopOffline"] + Self.flagOn, tab: "shop")
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30), "the Shop tab")
        for id in ["bras", "swim", "underwear"] {
            XCTAssertTrue(element(app, "shopTile-\(id)").waitForExistence(timeout: 10), "the \(id) tile")
        }
        XCTAssertLessThan(element(app, "shopTile-swim").frame.minY, element(app, "shopTile-big").frame.minY, "Shopping for comes first")
        keep(app, "shop-shopping-for")
        element(app, "shopTile-swim").tap()
        let list = element(app, "shopTileList")
        XCTAssertTrue(list.waitForExistence(timeout: 10), "Swim's list")
        XCTAssertTrue(list.buttons["shopStore-Walmart"].exists && list.buttons["shopStore-Aerie"].exists, "Walmart and Aerie sell swim")
        XCTAssertFalse(list.buttons["shopStore-Kindred Bravely"].exists, "a nursing store sells none")
        keep(app, "shop-swim-list")
        list.buttons["shopStore-Walmart"].tap()
        XCTAssertTrue(wait(app.buttons["shopPageTitle"], "label CONTAINS %@", "walmart.com", timeout: 15), "Walmart opened")
    }

    // MARK: My sizes (RULEBOOK 497.11, 512.12)

    /// Phase 523, Stage 2: what the grouped Swim and Underwear show for this body (ios/mySizes.test.js writes it from the
    /// engine the app runs).
    private func grouped(_ tab: String) throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "MySizesFixtureExpected", withExtension: "json"))
        let all = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        let garments = try XCTUnwrap(all["garments"] as? [String: Any])
        XCTAssertEqual(garments["body"] as? String, "32/38/29/40.5", "the fixture's body is the one saved here")
        return try XCTUnwrap(garments[tab] as? [String: Any])
    }

    private func string(_ object: [String: Any], _ key: String) -> String { object[key] as? String ?? "" }

    /// Phase 523, Stage 2 (the pre-run review, findings 1 and 3): the list scrolls under the iPhone's floating tab bar and
    /// under the search field, and XCUITest still calls an element there hittable (Phase 522, run 136), so a tap there
    /// lands on the bar. Before a tap, the target is dragged slowly into the clear middle of the screen.
    private func clearOfBars(_ app: XCUIApplication, _ target: XCUIElement) {
        let window = app.windows.firstMatch.frame
        let field = app.searchFields.firstMatch
        let top = field.exists ? max(field.frame.maxY, window.minY + 120) : window.minY + 160
        var lifts = 0
        while target.exists && lifts < 6 {
            let frame = target.frame
            let low = frame.maxY > window.maxY - 110
            let high = frame.minY < top + 8
            if !low && !high { break }
            let from = CGVector(dx: 0.5, dy: low ? 0.6 : 0.4)
            let to = CGVector(dx: 0.5, dy: low ? 0.4 : 0.6)
            app.coordinate(withNormalizedOffset: from).press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: to), withVelocity: .slow, thenHoldForDuration: 0.3)
            lifts += 1
        }
    }

    /// Phase 523, Stage 2: a tab's first card (its size once, "[n] brands", its first chip), then the refusals line at the
    /// bottom, closed, opened to its first brand with its badge.
    private func checkGroups(_ app: XCUIApplication, _ g: [String: Any], look: String, refusals: Bool) {
        let tab = string(g, "tab")
        let section = string(g, "section")
        guard let card = g["card"] as? [String: Any], let chip = g["chip"] as? [String: Any] else { return XCTFail("\(tab): no card in the fixture") }
        let heading = element(app, "mySizesGroup-\(tab)-\(section)-\(string(card, "key"))")
        nudge(app, to: heading)
        XCTAssertTrue(heading.exists, "\(tab)'s first card (\(look))")
        XCTAssertEqual(heading.label, string(card, "label"))
        XCTAssertEqual(app.descendants(matching: .any).matching(identifier: "mySizesGroup-\(tab)-\(section)-\(string(card, "key"))").count, 1, "one card for its size")
        let first = element(app, "mySizesChip-\(tab)-\(section)-\(string(chip, "id"))")
        nudge(app, to: first)
        XCTAssertEqual(first.label, string(chip, "label"))
        keep(app, "mysizes-\(tab)-grouped-\(look)")
        guard refusals, let title = g["refusedTitle"] as? String, let refused = g["refused"] as? [String: Any] else { return }
        // Found by its words, as Phase 461's fold is.
        let line = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Brands without your size")).firstMatch
        var tries = 0
        while !(line.exists && line.isHittable) && tries < 60 { app.swipeUp(); tries += 1 }
        XCTAssertTrue(line.exists, "\(tab)'s refusals line (\(look))")
        XCTAssertTrue(line.label.contains(title) || app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch.exists,
                      "titled with how many brands: \(title), read \(line.label)")
        let row = element(app, "mySizesRefusedRow-\(tab)-\(string(refused, "id"))-0")
        XCTAssertFalse(row.exists, "closed until she opens it")
        clearOfBars(app, line)
        line.tap()
        // A List makes no row it hasn't shown: brought up until it exists (the pre-run review, finding 3).
        var opens = 0
        while !row.waitForExistence(timeout: 2) && opens < 6 { app.swipeUp(velocity: .slow); opens += 1 }
        XCTAssertTrue(row.exists, "\(tab)'s refusals line opens")
        nudge(app, to: row)
        XCTAssertEqual(row.label, string(refused, "label"), "each brand with its badge and reason")
        keep(app, "mysizes-\(tab)-refusals-open-\(look)")
    }

    /// Bras, Swim and Underwear: Swim and Underwear lead with "Your Measured Sizes", then each brand; with no waist or
    /// hips saved, the row asks for them. Phase 523, Stage 2 (D; Dan, 2026-11-27): each brand grouped by the size it gives
    /// her, one card per size, the refusals in one line that opens; search finds one brand. In dark mode, Dan's.
    func testMySizesSwimAndUnderwear() throws {
        let swim = try grouped("swim")
        let underwear = try grouped("underwear")
        for look in Self.looks {
            let app = launch(["-myBody", "32/38/29/40.5", "-appearance", "dark"] + Self.flagOn + look.args, tab: "mysizes")
            XCTAssertTrue(element(app, "mySizesCategories").waitForExistence(timeout: 60), "Bras, Swim and Underwear (\(look.name))")
            XCTAssertTrue(app.buttons["mySizesCategory-bras"].isSelected, "Bras first: her bra sizes, as before")
            XCTAssertTrue(app.staticTexts["mySizesYourSize"].exists, "her bra size in Bras")
            app.buttons["mySizesCategory-swim"].tap()
            XCTAssertTrue(element(app, "mySizesUsualHeading").waitForExistence(timeout: 15), "Swim")
            XCTAssertEqual(element(app, "mySizesUsualHeading").label, "Your Measured Sizes")
            // At the largest text, the stacked Bras / Swim / Underwear pushes the last rows below the screen (run 2's audit).
            for g in ["swim_top", "swim_bottom", "one_piece"] {
                nudge(app, to: element(app, "mySizesUsual-\(g)"))
                XCTAssertTrue(element(app, "mySizesUsual-\(g)").exists, g)
            }
            // Phase 523 (UX-7, C; Dan, 2026-11-26): her own sizes stand alone, with no badge and no line under them.
            XCTAssertFalse(element(app, "mySizesUsualReason").exists, "no reason under her own sizes")
            XCTAssertFalse(app.staticTexts["Standard sizing for your measurements"].exists, "no line under her own sizes")
            keep(app, "mysizes-swim-\(look.name)")
            // Phase 523, Stage 2: Swim's first card, its size once and its brands as chips.
            checkGroups(app, swim, look: look.name, refusals: false)
            // The pre-run review, finding 2 (main's run 45853543740, the big iPhone, the largest text: "Underwear"): the
            // nudge down stopped with the button hittable but under the title and the search field, so the tap never
            // switched the tab. It is brought below the search field, and the switch is confirmed (the picker sets
            // isSelected), tapped once more if it didn't take.
            // Phase 534 (PRE_FINAL_BUILD.md, Part 1; build 136: the buttons at y 2.3 to 61 of 956, the tap beside the clock):
            // with the field not found, the check above let a button under the status bar through. Now the button's top
            // must also sit below the status bar and the navigation bar (the window's top plus 120 points, as
            // clearOfBars() keeps clear), wherever the field is.
            let pick = app.buttons["mySizesCategory-underwear"]
            let field = app.searchFields.firstMatch
            let clearTop = app.windows.firstMatch.frame.minY + 120
            var lifts = 0
            while !(pick.exists && pick.isHittable && pick.frame.minY > clearTop && (!field.exists || pick.frame.minY > field.frame.maxY + 8)) && lifts < 30 {
                app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)).press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.65)))
                lifts += 1
            }
            pick.tap()
            if !wait(pick, "isSelected == true", timeout: 3) { pick.tap() }
            XCTAssertTrue(wait(pick, "isSelected == true", timeout: 5), "Underwear picked (\(look.name))")
            // Main's run 45853543740 (the big iPhone): her underwear size wasn't found in 15 seconds; at the largest text
            // it can sit under the stacked Bras / Swim / Underwear, so it is waited for, then scrolled to.
            let usualUnderwear = element(app, "mySizesUsual-underwear")
            if !usualUnderwear.waitForExistence(timeout: 8) { nudge(app, to: usualUnderwear) }
            var back = 0
            while !usualUnderwear.exists && back < 10 { app.swipeDown(); back += 1 }
            XCTAssertTrue(usualUnderwear.exists, "Underwear (\(look.name))")
            keep(app, "mysizes-underwear-\(look.name)")
            checkGroups(app, underwear, look: look.name, refusals: true)
            if look.name == "default" {
                // Search finds a single brand, its own row, with no card.
                let other = try XCTUnwrap(underwear["other"] as? [String: Any])
                let field = app.searchFields.firstMatch
                XCTAssertTrue(field.waitForExistence(timeout: 10))
                var tries = 0
                while !field.isHittable && tries < 30 { app.swipeDown(); tries += 1 }
                field.tap()
                // The brand's name, as its row reads it (before the first comma).
                field.typeText(String(string(other, "label").split(separator: ",").first ?? "").lowercased())
                let found = element(app, "mySizesGarmentRow-\(string(other, "id"))")
                XCTAssertTrue(found.waitForExistence(timeout: 10), "search finds the brand, its own row")
                XCTAssertEqual(app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesGroup-'")).count, 0, "no card while she searches")
                keep(app, "mysizes-underwear-search")
            }
            app.terminate()
        }
        let app = launch(["-myBody", "32/38"] + Self.flagOn, tab: "mysizes")
        XCTAssertTrue(element(app, "mySizesCategories").waitForExistence(timeout: 60))
        app.buttons["mySizesCategory-underwear"].tap()
        let row = element(app, "mySizesAddWaistHips")
        XCTAssertTrue(row.waitForExistence(timeout: 15), "no waist or hips saved: the row")
        XCTAssertEqual(row.label, "Add waist and hips")
        XCTAssertEqual(row.value as? String, "For swim and underwear sizes, add your waist and hips.")
        keep(app, "mysizes-underwear-no-hips")
    }

    // MARK: Phase 533, Stage 2: My sizes' List (Dan's answers of 2026-11-29; RULEBOOK 533.1 to 533.5)
    //
    // What each test expects is the engine's own, from the fixture (UITests/MySizesFixtureExpected.json "garments"."list",
    // node ios/mySizes.test.js --write-fixture): answers.js mySizesListView() for the body saved here. In dark mode, Dan's.

    private static let listBody = ["-myBody", "32/38/29/40.5", "-appearance", "dark"]

    private func listFixture() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "MySizesFixtureExpected", withExtension: "json"))
        let all = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        let garments = try XCTUnwrap(all["garments"] as? [String: Any])
        XCTAssertEqual(garments["body"] as? String, "32/38/29/40.5", "the fixture's body is the one saved here")
        return try XCTUnwrap(garments["list"] as? [String: Any])
    }

    /// Brought onto the screen and clear of the bars (clearOfBars, Phase 523's pre-run review), then tapped. A control that
    /// marks itself picked (isSelected, as Bras / Swim / Underwear does) is waited for, and tapped once more only if the
    /// first tap never took (the pre-run review of Phase 523, finding 2).
    private func press(_ app: XCUIApplication, _ id: String, selects: Bool? = nil, _ what: String) {
        let target = element(app, id)
        if !target.waitForExistence(timeout: 5) { nudge(app, to: target) }
        nudge(app, to: target, hittable: true)
        clearOfBars(app, target)
        XCTAssertTrue(target.exists && target.isHittable, "\(what) on the screen")
        target.tap()
        guard let selects else { return }
        // A chip is marked picked by the engine's next answer, not by the tap (the pre-run review, finding 4): it is waited
        // for 20 seconds before the one retap, so a slow answer is never taken for a missed tap and picked off again.
        if !wait(target, "isSelected == %@", NSNumber(value: selects), timeout: 20) { target.tap() }
        XCTAssertTrue(wait(target, "isSelected == %@", NSNumber(value: selects), timeout: 10), "\(what) \(selects ? "picked" : "not picked")")
    }

    /// The List's count line, once it says what the engine says.
    private func countIs(_ app: XCUIApplication, _ text: String, _ what: String) {
        let count = element(app, "mySizesListCount")
        // Below the switch and the chips: looked for below first, then above (the pre-run review, finding 1).
        if !count.waitForExistence(timeout: 10) { nudge(app, to: count) }
        if !count.exists { nudge(app, to: count, up: false) }
        XCTAssertTrue(wait(count, "label == %@", text, timeout: 10), "\(what): \(text), read \(count.label)")
    }

    /// The List's rows drawn now, top to bottom by where they are on the screen (not by the order XCTest lists them in:
    /// the pre-run review, finding 2).
    private func drawnRows(_ app: XCUIApplication, tab: String) -> [String] {
        let rows = app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH %@", "mySizesListRow-\(tab)-"))
        return rows.allElementsBoundByIndex.filter { $0.exists }.map { ($0.identifier, $0.frame.minY) }
            .sorted { $0.1 < $1.1 }.map { $0.0 }
    }

    /// The List's first row: the brand the engine puts first, reading what the engine says, above every other row drawn.
    private func firstRow(_ app: XCUIApplication, tab: String, _ first: [String: Any]?, _ what: String) {
        guard let first else { return XCTFail("\(what): no first row in the fixture") }
        let id = "mySizesListRow-\(tab)-\(string(first, "id"))"
        let row = element(app, id)
        if !row.waitForExistence(timeout: 10) { nudge(app, to: row) }
        XCTAssertTrue(row.exists, "\(what): \(string(first, "id"))")
        XCTAssertEqual(row.label, string(first, "label"), what)
        XCTAssertEqual(drawnRows(app, tab: tab).first, id, "\(what): first in the List")
    }

    /// The List's first rows, in the engine's order, each brought onto the screen first (the pre-run review, finding 3).
    private func firstRows(_ app: XCUIApplication, tab: String, _ want: [[String: Any]], _ what: String) {
        firstRow(app, tab: tab, want.first, what)
        let ids = want.map { "mySizesListRow-\(tab)-\(string($0, "id"))" }
        if let last = ids.last { nudge(app, to: element(app, last)) }
        XCTAssertEqual(Array(drawnRows(app, tab: tab).prefix(ids.count)), ids, "\(what): the first rows in order")
    }

    /// Cards, then the List; Strong and her size's chip, then A to Z; Clear filters; each sort with Good and Fair picked;
    /// nothing passing; Cards again. Bras, at the default text.
    func testMySizesListFiltersAndSort() throws {
        let want = try listFixture()
        let bras = try XCTUnwrap(want["bras"] as? [String: Any])
        let strongYours = try XCTUnwrap(bras["strongYours"] as? [String: Any])
        let goodFair = try XCTUnwrap(bras["goodFair"] as? [String: Any])
        let sorts = try XCTUnwrap(goodFair["sorts"] as? [String: Any])
        let app = launch(Self.listBody + Self.flagOn, tab: "mysizes")
        XCTAssertTrue(element(app, "mySizesCategories").waitForExistence(timeout: 60), "My sizes")
        let cards = element(app, "mySizesView-cards")
        nudge(app, to: cards)
        XCTAssertTrue(cards.exists, "Cards / List, on Bras")
        XCTAssertTrue(cards.isSelected, "Cards, the first time")
        XCTAssertTrue(gone(app, "mySizesSort", timeout: 1), "no sort on the cards")
        keep(app, "mysizes-list-cards")
        press(app, "mySizesView-list", selects: true, "List")
        countIs(app, string(bras, "count"), "the List, every brand")
        firstRow(app, tab: "bras", bras["first"] as? [String: Any], "Popular, nothing picked")
        XCTAssertEqual(element(app, "mySizesSort").label, "Sort: Popular", "Popular, the default")
        keep(app, "mysizes-list-popular")
        // Strong and her size's chip: the brands with a size that is both.
        press(app, "mySizesChip-rating-strong", selects: true, "Strong")
        press(app, "mySizesChip-size-\(string(bras, "yours"))", selects: true, "her size's chip")
        countIs(app, string(strongYours, "count"), "Strong and her size")
        firstRow(app, tab: "bras", strongYours["first"] as? [String: Any], "Strong and her size, Popular")
        XCTAssertTrue(element(app, "mySizesClearFilters").exists, "Clear filters, with a chip picked")
        keep(app, "mysizes-list-strong-size")
        // Sorted A to Z: the same brands, by name.
        press(app, "mySizesSort", "the sort's button")
        press(app, "mySizesSortOption-az", "A to Z")
        XCTAssertTrue(wait(element(app, "mySizesSort"), "label == %@", string(bras, "azButton"), timeout: 10), "Sort: A to Z")
        XCTAssertTrue(gone(app, "mySizesSortOption-az", timeout: 5), "the four close once one is picked")
        countIs(app, string(strongYours, "count"), "Strong and her size, A to Z")
        firstRow(app, tab: "bras", strongYours["az"] as? [String: Any], "Strong and her size, A to Z")
        keep(app, "mysizes-list-strong-size-az")
        // Clear filters: every brand again, no chip picked; the sort stays.
        press(app, "mySizesClearFilters", "Clear filters")
        countIs(app, string(bras, "count"), "every brand again")
        XCTAssertTrue(wait(element(app, "mySizesChip-rating-strong"), "isSelected == false", timeout: 5), "Strong cleared")
        XCTAssertTrue(gone(app, "mySizesClearFilters", timeout: 5), "nothing to clear")
        XCTAssertEqual(element(app, "mySizesSort").label, string(bras, "azButton"), "the sort stays")
        firstRow(app, tab: "bras", bras["az"] as? [String: Any], "every brand, A to Z")
        // Each sort, with Good and Fair picked (where the four orders differ in their first two rows).
        press(app, "mySizesChip-rating-good", selects: true, "Good")
        press(app, "mySizesChip-rating-fair", selects: true, "Fair")
        countIs(app, string(goodFair, "count"), "Good and Fair")
        for sort in ["popular", "size", "az", "rating"] {
            let s = try XCTUnwrap(sorts[sort] as? [String: Any])
            press(app, "mySizesSort", "the sort's button")
            press(app, "mySizesSortOption-\(sort)", "the sort \(sort)")
            XCTAssertTrue(wait(element(app, "mySizesSort"), "label == %@", string(s, "button"), timeout: 10), string(s, "button"))
            XCTAssertTrue(gone(app, "mySizesSortOption-\(sort)", timeout: 5), "the four close once one is picked")
            firstRows(app, tab: "bras", s["rows"] as? [[String: Any]] ?? [], "Good and Fair, \(sort)")
            keep(app, "mysizes-list-sort-\(sort)")
        }
        press(app, "mySizesClearFilters", "Clear filters")
        countIs(app, string(bras, "count"), "every brand again")
        // Nothing passes: Strong, and Without your size (at the end of its sideways row: the row is swiped to it).
        press(app, "mySizesChip-rating-strong", selects: true, "Strong")
        let without = element(app, "mySizesChip-has-without")
        var swipes = 0
        while !(without.exists && without.isHittable) && swipes < 4 { element(app, "mySizesChip-rating-fair").swipeLeft(); swipes += 1 }
        press(app, "mySizesChip-has-without", selects: true, "Without your size")
        let none = element(app, "mySizesNoMatches")
        if !none.waitForExistence(timeout: 10) { nudge(app, to: none) }
        XCTAssertTrue(none.exists, "nothing passes")
        let empty = try XCTUnwrap(bras["empty"] as? [String: Any])
        XCTAssertEqual(element(app, "mySizesNoMatchesTitle").label, string(empty, "title"))
        XCTAssertEqual(element(app, "mySizesNoMatchesLine").label, string(empty, "line"))
        XCTAssertEqual(element(app, "mySizesClearFilters").label, string(empty, "button"))
        XCTAssertEqual(app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesListRow-'")).count, 0, "no row")
        keep(app, "mysizes-list-empty")
        press(app, "mySizesClearFilters", "Clear filters, the button")
        XCTAssertTrue(gone(app, "mySizesNoMatches", timeout: 10), "the brands again")
        // Cards again: today's grouped view, as before.
        press(app, "mySizesView-cards", selects: true, "Cards")
        XCTAssertTrue(gone(app, "mySizesSort", timeout: 5), "no sort on the cards")
        let card = app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesGroup-bras-'")).firstMatch
        nudge(app, to: card)
        XCTAssertTrue(card.exists, "the grouped cards")
    }

    /// Swim's piece chips (Tops), at the default text; then the List at the largest text, the switch over the sort and
    /// each row stacked, with Strong picked.
    func testMySizesListSwimPiecesAndLargestText() throws {
        let want = try listFixture()
        let swim = try XCTUnwrap(want["swim"] as? [String: Any])
        let tops = try XCTUnwrap(swim["tops"] as? [String: Any])
        let bras = try XCTUnwrap(want["bras"] as? [String: Any])
        let app = launch(Self.listBody + Self.flagOn, tab: "mysizes")
        XCTAssertTrue(element(app, "mySizesCategories").waitForExistence(timeout: 60), "My sizes")
        press(app, "mySizesCategory-swim", selects: true, "Swim")
        press(app, "mySizesView-list", selects: true, "List")
        countIs(app, string(swim, "count"), "Swim's List")
        press(app, "mySizesChip-piece-swim_top", selects: true, "Tops")
        countIs(app, string(tops, "count"), "Tops")
        firstRow(app, tab: "swim", tops["first"] as? [String: Any], "Tops")
        XCTAssertFalse(element(app, "mySizesChip-piece-swim_bottom").isSelected, "one piece at a time")
        keep(app, "mysizes-list-swim-tops")
        app.terminate()
        let big = launch(Self.listBody + Self.flagOn + Self.largest, tab: "mysizes")
        XCTAssertTrue(element(big, "mySizesCategories").waitForExistence(timeout: 60), "My sizes, the largest text")
        press(big, "mySizesView-list", selects: true, "List, the largest text")
        let list = element(big, "mySizesView-list")
        let sort = element(big, "mySizesSort")
        nudge(big, to: sort, hittable: true)
        XCTAssertTrue(sort.exists, "the sort, the largest text")
        XCTAssertGreaterThanOrEqual(sort.frame.minY, list.frame.maxY - 1, "the sort under the switch at the largest text")
        press(big, "mySizesChip-rating-strong", selects: true, "Strong, the largest text")
        firstRow(big, tab: "bras", (try XCTUnwrap(bras["strong"] as? [String: Any]))["first"] as? [String: Any], "Strong, the largest text")
        keep(big, "mysizes-list-largest")
        let row = big.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesListRow-bras-'")).firstMatch
        nudge(big, to: row, hittable: true)
        clearOfBars(big, row)
        keep(big, "mysizes-list-largest-row")
    }

    /// The view and the sort she chose last are kept on the device (ShopPlaces; the UI tests start from a saved record,
    /// -shopPlaces): My sizes opens on the List, A to Z. Her chips are never kept.
    func testMySizesListKeepsTheViewAndSort() throws {
        let want = try listFixture()
        let bras = try XCTUnwrap(want["bras"] as? [String: Any])
        let places = "{\"welcomed\":true,\"mySizesView\":\"list\",\"mySizesSort\":\"az\"}"
        let app = launch(Self.listBody + Self.flagOn + ["-shopPlaces", places], tab: "mysizes")
        XCTAssertTrue(element(app, "mySizesCategories").waitForExistence(timeout: 60), "My sizes")
        let list = element(app, "mySizesView-list")
        nudge(app, to: list)
        XCTAssertTrue(list.exists && list.isSelected, "the List, as she left it")
        XCTAssertTrue(wait(element(app, "mySizesSort"), "label == %@", string(bras, "azButton"), timeout: 15), "A to Z, as she left it")
        countIs(app, string(bras, "count"), "every brand: no chip kept")
        firstRow(app, tab: "bras", bras["az"] as? [String: Any], "A to Z")
        XCTAssertFalse(element(app, "mySizesChip-rating-strong").isSelected, "her chips are never kept")
        keep(app, "mysizes-list-kept")
    }

    // MARK: Saved (RULEBOOK 497.11, 512.12)

    /// Each item names its kind, first, as a screen reader hears its row (each row is one element, SavedBrasUITests'
    /// savedBrasOpen-n); a set shows "Top [size] · Bottom [size]"; the tab's title "Saved". Newest first: the three kinds
    /// seeded after the bra.
    func testSavedNamesEachKind() {
        let app = launch(["-savedSeed", "1", "-savedKinds"] + Self.flagOn, tab: "saved")
        XCTAssertTrue(element(app, "savedBrasOpen-0").waitForExistence(timeout: 30), "Saved")
        XCTAssertTrue(app.navigationBars["Saved"].exists, "the tab's title \"Saved\"")
        for (index, word) in ["Underwear", "Swim set", "Swim top", "Bra"].enumerated() {
            let row = element(app, "savedBrasOpen-\(index)")
            reveal(app, row)
            let value = row.value as? String ?? ""
            XCTAssertTrue(value.hasPrefix(word + ". "), "row \(index) names its kind, \(word): \(value)")
        }
        let set = element(app, "savedBrasOpen-1")
        XCTAssertTrue((set.value as? String ?? "").contains("Top L \u{00B7} Bottom M"), "a set's two sizes: \(String(describing: set.value))")
        keep(app, "saved-kinds")
    }

    // MARK: The app's card (RULEBOOK 512.12)

    /// The Shop tab's card on a saved bra listing: no "Measured Size" heading, Save at the left and "Saved" at the right of
    /// one line; and the bra's answer as before.
    func testTheAppsCardHasNoHeadingAndSaveAndSavedShareALine() {
        for look in Self.looks {
            let app = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38"] + Self.flagOn + look.args, tab: "shop")
            let bar = element(app, "shopSizeBar")
            XCTAssertTrue(bar.waitForExistence(timeout: 60), "the size bar")
            XCTAssertTrue(wait(bar, "label CONTAINS 'Match' OR label CONTAINS 'size'", timeout: 120), "the bar answered: \(bar.label)")
            // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
            XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the card opened")
            // Phase 520: the card's spoken words with the flag on (RULEBOOK words N2, Fix B's): "Save this item", "Saved, [n]".
            let save = app.webViews.buttons["Save this item"]
            XCTAssertTrue(save.waitForExistence(timeout: 20), "Save (\(look.name))")
            let saved = app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Saved, '")).firstMatch
            XCTAssertTrue(saved.exists, "\"Saved\" (\(look.name))")
            XCTAssertEqual(save.frame.midY, saved.frame.midY, accuracy: 12, "Save and \"Saved\" on one line (\(look.name))")
            XCTAssertLessThan(save.frame.maxX, saved.frame.minX, "Save at the left, \"Saved\" at the right (\(look.name))")
            // The heading by its type, as SavedBrasUITests finds the list's heading (webViews.staticTexts): popup.html's <title> also
            // labels the web content's root "Measured Size" (GuideScreenProbe finds Safari's card by it), so a query of any type
            // would count that.
            XCTAssertEqual(app.webViews.staticTexts.matching(NSPredicate(format: "label == %@", "Measured Size")).count, 0, "no \"Measured Size\" heading (\(look.name))")
            keep(app, "app-card-bra-\(look.name)")
            app.terminate()
        }
    }

    // MARK: The Shop bar on a swim listing (Phase 520, the 1.1.0 audit's F6.1 / F4.4 / F11.1 and F6.4)

    /// The gate's frozen page of Victoria's Secret's bikini bottom (ios/scripts/stage.js SHOP_SWIM_FIXTURES): the iPhone
    /// capture on the iPhone, the computer capture on the iPad, whose Shop tab asks for the desktop page as Safari does.
    /// Each launched by its name (a static string), so fixture-elements.js --check reads each page's own elements.
    private static let swimBottom = "vs-swim-bikini-bottom-iphone"
    private static let swimBottomComputer = "vs-swim-bikini-bottom-computer"
    /// Calypsa's set, a picker for each piece.
    private static let swimSet = "calypsa-swim-set-two-pickers-iphone"
    private static let swimSetComputer = "calypsa-swim-set-two-pickers-computer"

    /// No hips saved (every shopper from 1.0, the day 1.1.0 lands): the bar says Home's ask (RULEBOOK words N11) and a tap
    /// opens the card at "Add your hips to size this". It said "Your size couldn't be read here" and a tap read again.
    func testTheShopBarAsksForHipsAndOpensTheCard() {
        for look in Self.looks {
            let app: XCUIApplication
            if device == "ipad" {
                app = launch(["-shopFixture", Self.swimBottomComputer, "-shopBody", "32/38"] + Self.flagOn + look.args, tab: "shop")
            } else {
                app = launch(["-shopFixture", Self.swimBottom, "-shopBody", "32/38"] + Self.flagOn + look.args, tab: "shop")
            }
            let bar = element(app, "shopSizeBar")
            XCTAssertTrue(bar.waitForExistence(timeout: 60), "the size bar")
            XCTAssertTrue(wait(bar, "label BEGINSWITH 'Swim bottoms are sized by your hips.'", timeout: 90), "the bar asks for her hips (\(look.name)): \(bar.label)")
            XCTAssertEqual(bar.label, "Swim bottoms are sized by your hips. Add your hips.")
            keep(app, "shop-swim-bottom-asks-\(look.name)")
            // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
            XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the card opened (\(look.name))")
            XCTAssertTrue(app.webViews.staticTexts["Add your hips to size this"].waitForExistence(timeout: 20), "the card asks in place (\(look.name))")
            keep(app, "shop-swim-bottom-card-asks-\(look.name)")
            app.terminate()
        }
    }

    /// Her hips saved: the bikini bottom's size alone, never "(your 32DDD)" beside it (F6.4, F4.5); a set, "Top [L] · Bottom [M]"
    /// (513.5), where the bar showed no size at all.
    func testTheShopBarOnASwimSizeAndASet() {
        let bottom: XCUIApplication
        if device == "ipad" {
            bottom = launch(["-shopFixture", Self.swimBottomComputer, "-shopBody", "32/38/29/40.5"] + Self.flagOn, tab: "shop")
        } else {
            bottom = launch(["-shopFixture", Self.swimBottom, "-shopBody", "32/38/29/40.5"] + Self.flagOn, tab: "shop")
        }
        let bar = element(bottom, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 60), "the size bar")
        XCTAssertTrue(wait(bar, "label CONTAINS 'Match'", timeout: 90), "the bar answered: \(bar.label)")
        XCTAssertFalse(bar.label.contains("your 3"), "no bra size beside a swim size: \(bar.label)")
        keep(bottom, "shop-swim-bottom-size")
        bottom.terminate()
        let set: XCUIApplication
        if device == "ipad" {
            set = launch(["-shopFixture", Self.swimSetComputer, "-shopBody", "32/38/29/40.5"] + Self.flagOn, tab: "shop")
        } else {
            set = launch(["-shopFixture", Self.swimSet, "-shopBody", "32/38/29/40.5"] + Self.flagOn, tab: "shop")
        }
        let setBar = element(set, "shopSizeBar")
        XCTAssertTrue(setBar.waitForExistence(timeout: 60), "the size bar")
        XCTAssertTrue(wait(setBar, "label CONTAINS 'Top ' AND label CONTAINS ' \u{00B7} Bottom '", timeout: 90), "the set's two sizes: \(setBar.label)")
        keep(set, "shop-swim-set")
        // Phase 534 (PRE_FINAL_BUILD.md, Part 3): the set's card opened, for the App Store's screenshots (light, the default
        // text, a demo body), as the swim bottom's card opens in testTheShopBarAsksForHipsAndOpensTheCard.
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        XCTAssertTrue(setBar.measuredOpenCard(set.buttons["shopCardDone"]), "the set's card opened")
        // Phase 537's first copy run (its pre-run review): the picture waits for the card's own words (its reason, "Sized
        // piece by piece", src/garmentCard.js), as testTheShopBarAsksForHipsAndOpensTheCard waits for its card's line, so it
        // is never of an empty card. A wait only: what the test checks is unchanged.
        _ = set.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Sized piece by piece")).firstMatch.waitForExistence(timeout: 20)
        keep(set, "shop-swim-set-card")
    }

    // MARK: The scanner (RULEBOOK 512.9, 512.10)

    private func scan(_ tag: String, body: String = "32/38/29/40.5", _ extra: [String] = []) -> XCUIApplication {
        let app = launch(["-myBody", body, "-scanStandIn", tag] + Self.flagOn + extra, tab: "home")
        let button = element(app, "homeScanTag")
        XCTAssertTrue(button.waitForExistence(timeout: 20), "Home's \"Scan a tag in a store\"")
        XCTAssertEqual(button.value as? String, "Hold a tag to the camera. See if it's your size.", "the card's line, flag on")
        button.tap()
        return app
    }

    /// A tag that names no garment: "What are you holding?" with its six choices; "Underwear" gives the Beta's answer.
    func testWhatAreYouHoldingThenABetaAnswer() {
        for look in Self.looks {
            let app = scan("beta-question", look.args)
            XCTAssertTrue(element(app, "scanQuestion").waitForExistence(timeout: 20), "the question (\(look.name))")
            XCTAssertTrue(app.descendants(matching: .any)["What are you holding?"].exists, "What are you holding?")
            for value in ["bra", "swim_top", "swim_bottom", "one_piece", "underwear", "other"] {
                XCTAssertTrue(element(app, "scanOption-\(value)").exists, "the choice \(value)")
            }
            keep(app, "scan-question-\(look.name)")
            reveal(app, element(app, "scanOption-underwear"))
            element(app, "scanOption-underwear").tap()
            XCTAssertTrue(element(app, "scanAnswer").waitForExistence(timeout: 20), "the answer (\(look.name))")
            // Phase 541 (Dan, 2026-12-05): no "Beta" anywhere a shopper sees it; the rule behind it stays (Good Match at most).
            XCTAssertTrue(gone(app, "scanBeta", timeout: 1), "no Beta chip")
            XCTAssertTrue(element(app, "scanBadge").label.hasPrefix("Good Match") || element(app, "scanBadge").label.hasPrefix("Fair Match"), "Good Match at most: \(element(app, "scanBadge").label)")
            let report = app.buttons["scanReport"]
            reveal(app, report)
            XCTAssertTrue(report.exists, "Report a wrong answer")
            XCTAssertEqual(report.label, "Report a wrong answer")
            XCTAssertTrue(element(app, "scanReportMeasurements").exists, "Add my measurements")
            keep(app, "scan-beta-answer-\(look.name)")
            app.terminate()
        }
    }

    /// Phase 520 (the 1.1.0 audit, F6.2): "Type the brand and size", then "What are you holding?": the choice is answered for
    /// the tag she typed (ScanUITests.testTypedFallback's steps). The sheet went blank. And F6.3: a size it can't read keeps
    /// the form and says so (RULEBOOK words N19), where the sheet went blank too.
    private func typeTag(_ app: XCUIApplication, brand typed: String, pick: String, size sizeText: String) {
        let typeIt = element(app, "scanTypeIt")
        XCTAssertTrue(typeIt.waitForExistence(timeout: 20), "Type the brand and size")
        typeIt.tap()
        let brand = element(app, "scanBrandField")
        XCTAssertTrue(brand.waitForExistence(timeout: 10))
        brand.tap()
        brand.typeText(typed)
        let suggestion = element(app, "scanSuggestion-\(pick)")
        XCTAssertTrue(suggestion.waitForExistence(timeout: 10), "the brand \(pick)")
        suggestion.tap()
        let size = element(app, "scanSizeField")
        size.tap()
        // The box's own Return shows her size (Phase 520, known item 5): no tap with the keyboard up, which went to the
        // system on the iPad in run 2. ScanUITests.testTypedFallback taps "Show my size" itself.
        size.typeText(sizeText + "\n")
    }

    func testATypedTagIsAnsweredAfterTheQuestion() {
        let app = scan("nothing")
        typeTag(app, brand: "Aer", pick: "aerie", size: "M")
        XCTAssertTrue(element(app, "scanQuestion").waitForExistence(timeout: 20), "What are you holding?")
        reveal(app, element(app, "scanOption-underwear"))
        element(app, "scanOption-underwear").tap()
        XCTAssertTrue(element(app, "scanAnswer").waitForExistence(timeout: 20), "the answer for the typed tag, not a blank sheet")
        XCTAssertEqual(element(app, "scanLine").label, "This tag is M. Your size at Aerie is L.")
        XCTAssertTrue(gone(app, "scanBeta", timeout: 1), "no Beta chip (Phase 541)")
        keep(app, "scan-typed-answered")
    }

    func testATypedSizeItCantReadSaysSo() {
        let app = scan("nothing")
        typeTag(app, brand: "Wac", pick: "wacoal", size: "8")
        let message = element(app, "scanTypedMessage")
        XCTAssertTrue(message.waitForExistence(timeout: 20), "the form says what it couldn't read")
        XCTAssertEqual(message.label, "Couldn't read \"8\" as a size. Type it as the tag shows it, such as 34DD or M.")
        XCTAssertTrue(element(app, "scanSizeField").exists, "the form stays, to type it again")
        keep(app, "scan-typed-unread")
    }

    /// A tag that names its garment answers at once: Maidenform's hipster, her size at Maidenform, Good Match, the Beta.
    func testABetaAnswerOnAnUnderwearTag() {
        let app = scan("beta-underwear")
        XCTAssertTrue(element(app, "scanAnswer").waitForExistence(timeout: 20), "the answer")
        XCTAssertEqual(element(app, "scanLine").label, "This is your size at Maidenform.")
        XCTAssertTrue(element(app, "scanBadge").label.hasPrefix("Good Match"), element(app, "scanBadge").label)
        XCTAssertTrue(gone(app, "scanBeta", timeout: 1), "no Beta chip (Phase 541)")
        keep(app, "scan-beta-underwear")
    }

    /// No hips saved: "Add your hips to size this" in the sheet; her hips typed, it answers.
    func testAddYourHipsInTheSheet() {
        let app = scan("beta-underwear", body: "32/38")
        let ask = element(app, "scanAsk")
        XCTAssertTrue(ask.waitForExistence(timeout: 20), "the ask in the sheet")
        XCTAssertTrue(app.descendants(matching: .any)["Add your hips to size this"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["Around the fullest part of your hips."].exists)
        keep(app, "scan-ask-hips")
        let box = app.textFields["scanAsk-hips"]
        XCTAssertTrue(box.exists, "the hips box")
        var focused = false
        for _ in 0..<3 {
            box.tap()
            if wait(box, "hasKeyboardFocus == true", timeout: 5) { focused = true; break }
        }
        XCTAssertTrue(focused, "the hips box took the cursor")
        // Phase 520 (the 1.1.0 audit, known item 5 and F6.7): on the iPad, her hips with a decimal comma and the keyboard's
        // own Return, the keyboard up, answer it (a tap on the button with the keyboard up went to the system there, run 2).
        // The iPhone's number pad has neither a comma here nor a Return: its tap, below, as before.
        if device == "ipad" {
            box.typeText("40,5\n")
            XCTAssertTrue(element(app, "scanAnswer").waitForExistence(timeout: 20), "answered from the keyboard, its comma read as a point")
            XCTAssertTrue(gone(app, "scanBeta", timeout: 1), "no Beta chip (Phase 541)")
            keep(app, "scan-ask-answered")
            return
        }
        box.typeText("40.5")
        // Full run 2 (44945405032, the iPad): with the keyboard up, the tap on Show landed on the button but its action
        // never ran (the cursor stayed in the box); the system took it, putting its keyboard away for the small pencil
        // palette in the corner. So, as on an iPad, the keyboard's own Hide keyboard key first (the iPhone's number pad
        // has none), then the same tap and the same answer.
        let hide = app.keyboards.buttons["Hide keyboard"]
        if hide.exists && hide.isHittable {
            hide.tap()
            _ = wait(app.keyboards.firstMatch, "exists == false", timeout: 5)
        }
        let show = app.buttons["scanAskShow"]
        reveal(app, show)
        // Run 1 (the iPad): the sheet was still rising with the keyboard, so the tap landed where the button had been,
        // outside the sheet, and closed it. Tapped once the button has stopped moving.
        XCTAssertTrue(settled(show), "Show my size, still")
        show.tap()
        XCTAssertTrue(element(app, "scanAnswer").waitForExistence(timeout: 20), "answered once her hips are in")
        XCTAssertTrue(gone(app, "scanBeta", timeout: 1), "no Beta chip (Phase 541)")
        keep(app, "scan-ask-answered")
    }

    /// A kind it doesn't size: "Not sized here" and its line.
    func testAKindItDoesNotSize() {
        let app = scan("beta-not-sized")
        let card = element(app, "scanNotABra")
        XCTAssertTrue(card.waitForExistence(timeout: 20))
        XCTAssertTrue(card.label.contains("Not sized here"), card.label)
        XCTAssertTrue(card.label.contains("Measured Size sizes bras, swimwear and underwear, so there's no size for this here."), card.label)
        keep(app, "scan-not-sized")
    }

    /// The bra scanner, unchanged with the flag on: Wacoal's 32DDD is her size in her hand, Best Match, no Beta.
    func testTheBraScannerIsUnchanged() {
        let app = scan("best-match")
        XCTAssertTrue(element(app, "scanAnswer").waitForExistence(timeout: 20), "the answer")
        // Phase 541 (Dan's pick for mockup 1, option A): her size is the verdict, the tag's size in the top line.
        XCTAssertEqual(element(app, "scanHolding").label, "You're holding: 32DDD (Wacoal)")
        XCTAssertEqual(element(app, "scanVerdict").label, "Your size")
        XCTAssertEqual(element(app, "scanLine").label, "This is your size at Wacoal, and you're holding it.")
        XCTAssertTrue(element(app, "scanBadge").label.hasPrefix("Best Match"), element(app, "scanBadge").label)
        XCTAssertTrue(gone(app, "scanBeta", timeout: 1), "no Beta on a bra")
        XCTAssertTrue(gone(app, "scanReport", timeout: 1), "no report button on a bra")
        keep(app, "scan-bra-unchanged")
    }

    // MARK: The flag off: nothing new

    /// One pass with the flag off: no tab card, no Fit guides row, no Shopping for tiles, no Bras / Swim / Underwear in
    /// My sizes, no kind in Saved, the card's heading kept, and the scanner's question "Is it a bra?" with no Beta.
    func testNothingNewWithTheFlagOff() {
        let home = launch(["-myBody", "32/38/29/40.5", "-shopOffline"] + Self.flagOff, tab: "home")
        XCTAssertTrue(home.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
        for id in ["homeSizeTabs", "homeSizeInfo", "homeFitGuides", "homeAddHips", "homeSwimTop"] {
            XCTAssertTrue(gone(home, id, timeout: 1), "no \(id)")
        }
        XCTAssertEqual(element(home, "homeScanTag").value as? String, "Hold a bra's tag to the camera. See if it's your size.", "the scan card's line, as before")
        home.terminate()
        let shop = launch(["-shopOffline"] + Self.flagOff, tab: "shop")
        XCTAssertTrue(element(shop, "shopHome").waitForExistence(timeout: 30))
        for id in ["shopTile-bras", "shopTile-swim", "shopTile-underwear"] { XCTAssertTrue(gone(shop, id, timeout: 1), "no \(id)") }
        shop.terminate()
        let sizes = launch(["-myBody", "32/38/29/40.5"] + Self.flagOff, tab: "mysizes")
        XCTAssertTrue(sizes.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        XCTAssertTrue(gone(sizes, "mySizesCategories", timeout: 1), "no Bras, Swim and Underwear")
        // Phase 533: and no Cards / List switch, sort or chip.
        XCTAssertTrue(gone(sizes, "mySizesView-list", timeout: 1), "no Cards / List switch")
        XCTAssertTrue(gone(sizes, "mySizesSort", timeout: 1), "no sort")
        sizes.terminate()
        let saved = launch(["-savedSeed", "1", "-savedKinds"] + Self.flagOff, tab: "saved")
        XCTAssertTrue(element(saved, "savedBrasOpen-0").waitForExistence(timeout: 30))
        XCTAssertTrue(saved.navigationBars["Saved bras"].exists, "the title, as before")
        XCTAssertFalse((element(saved, "savedBrasOpen-0").value as? String ?? "").hasPrefix("Underwear. "), "no kind in a row's words")
        saved.terminate()
        let card = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38"] + Self.flagOff, tab: "shop")
        let bar = element(card, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 60))
        XCTAssertTrue(wait(bar, "label CONTAINS 'Match' OR label CONTAINS 'size'", timeout: 60))
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        XCTAssertTrue(bar.measuredOpenCard(card.buttons["shopCardDone"]))
        XCTAssertTrue(card.webViews.staticTexts["Measured Size"].waitForExistence(timeout: 20), "the card keeps its heading")
        card.terminate()
        let scanner = launch(["-myBody", "32/38", "-scanStandIn", "is-it-a-bra"] + Self.flagOff, tab: "home")
        XCTAssertTrue(element(scanner, "homeScanTag").waitForExistence(timeout: 20))
        element(scanner, "homeScanTag").tap()
        XCTAssertTrue(element(scanner, "scanQuestion").waitForExistence(timeout: 20))
        XCTAssertTrue(scanner.descendants(matching: .any)["Is it a bra?"].exists, "the bra question, as before")
        XCTAssertTrue(gone(scanner, "scanOption-swim_top", timeout: 1), "no swim choices")
        keep(scanner, "flag-off-scanner")
    }
}
