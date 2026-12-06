// Phase 470 (Dan's answers and his OK on the mockup, 2026-11-04): "How should it fit?" (since Phase 523, "How should a bra fit?"), the Breast
// shape guide, "Bought it? Tell us how it fit." and the Band and Cup pickers, driven in the simulator on
// iPhone and on iPad (.github/workflows/ios.yml). These first run on the next Mac run, in the 1.0.8 release
// phase: this phase has no Mac run, so expect to adjust them. Their words are the approved lines;
// ios/ios.test.js checks each against them without a Mac. Every launch keeps everything in memory, so
// no test meets another's. Demo bodies only. Light and dark, the usual and the largest text, portrait
// and landscape.

import XCTest

final class FitAndShapeUITests: XCTestCase {
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    override func setUp() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    /// Phase 520 (the 1.1.0 audit, F10.1 / F11.7): Home's two guide tiles and its "?" with "Add the size you wear now" are the
    /// flag-off Home (a bra-only hotfix); since the flip the app is flag on (one Fit guides row, SwimUnderwearUITests), so
    /// the tests of those tiles set the flag off themselves.
    private static let flagOff = ["-swimUnderwear", "off"]

    private func launch(_ extra: [String], tab: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab, "-welcomed"] + extra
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

    private func reveal(_ app: XCUIApplication, _ target: XCUIElement, up: Bool = true) {
        var tries = 0
        while !(target.exists && target.isHittable) && tries < 14 {
            if up { app.swipeUp() } else { app.swipeDown() }
            tries += 1
        }
    }

    /// Phase 537's first run in the public copy (its pre-run review): reveal() stops once a control is hittable, which can
    /// leave it at the bottom edge under the floating tab bar, where a tap can land on the bar. The control is dragged up
    /// until it is clear of the bar (SwimUnderwearUITests' clearOfBars(), its lower half), at most 6 times.
    private func clearOfTabBar(_ app: XCUIApplication, _ target: XCUIElement) {
        let window = app.windows.firstMatch.frame
        var lifts = 0
        while target.exists && target.frame.maxY > window.maxY - 110 && lifts < 6 {
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)), withVelocity: .slow, thenHoldForDuration: 0.3)
            lifts += 1
        }
    }

    /// Phase 533: whether the element's label becomes the words given within the time (SwimUnderwearUITests' wait()).
    private func waitForLabel(_ target: XCUIElement, _ label: String, timeout: TimeInterval) -> Bool {
        let done = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == %@", label), object: target)
        return XCTWaiter().wait(for: [done], timeout: timeout) == .completed
    }

    private func mySizes(_ extra: [String] = []) -> XCUIApplication {
        let app = launch(["-myBody", "32/38"] + extra, tab: "mysizes")
        XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60), "My sizes")
        return app
    }

    /// The October 26 controls sweep: each picker says its name once, with its value.
    func testThePickersSayTheirNameOnce() {
        let app = launch(["-myBody", "32/38"] + Self.flagOff, tab: "home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
        // Phase 502: "Add the size you wear now" is behind the "?" after "It may not be the size you wear now."
        app.buttons["homeSizeMore"].tap()
        XCTAssertTrue(app.buttons["homeWearNow"].waitForExistence(timeout: 10), "the ? opens the line and its button")
        app.buttons["homeWearNow"].tap()
        let band = element(app, "wearNowBand")
        let cup = element(app, "wearNowCup")
        XCTAssertTrue(band.waitForExistence(timeout: 10), "the picker")
        // Phase 471 (run 108): a menu picker's label is its name and then its value, as VoiceOver reads it ("Band, I'm
        // not sure" with nothing picked); run 107's "Band, Band" was the name twice. Each name once, then its value.
        // Phase 520 (known item 1; RULEBOOK words N25): the empty choice is "Band" and "Cup", the value read after the name.
        XCTAssertEqual([band.label, cup.label], ["Band, Band", "Cup, Cup"], "each picker has its name once, with its value")
        // Phase 520 (the pre-run review, item 10): the empty choice is now "Band" and "Cup", which the picker's button shows
        // as its value; the title beside each is still hidden, so no such text outside its picker.
        let outside = { (picker: XCUIElement, name: String) in
            app.staticTexts.matching(NSPredicate(format: "label == %@", name)).allElementsBoundByIndex.filter { !picker.frame.contains($0.frame) }.count
        }
        XCTAssertEqual(outside(band, "Band"), 0, "the text beside it is hidden from VoiceOver")
        XCTAssertEqual(outside(cup, "Cup"), 0, "the text beside it is hidden from VoiceOver")
    }

    func testHowShouldItFitFromMySizes() {
        for appearance in ["light", "dark"] {
            for (name, look) in [("default", [String]()), ("largest", Self.largest)] {
                let app = mySizes(["-appearance", appearance] + look)
                let row = app.buttons["mySizesFitGuide"]
                reveal(app, row)
                XCTAssertEqual(row.label, "How should a bra fit?")
                row.tap()
                XCTAssertTrue(element(app, "fitGuide").waitForExistence(timeout: 10), "the screen")
                // Phase 520 (the pre-run review, item 3): RULEBOOK words E27 (Fix B regenerated GuideData.swift).
                XCTAssertEqual(element(app, "fitIntro").label, "These signs show how this bra is working on you.")
                XCTAssertEqual(element(app, "fitSee-F4").label, "The band rides up in the back")
                keep(app, "fit-guide-top-\(appearance)-\(name)")
                let last = element(app, "fitLastLine")
                reveal(app, last)
                XCTAssertEqual(last.label, "Still not right? Tell us with Report a wrong size on that bra's card.")
                keep(app, "fit-guide-end-\(appearance)-\(name)")
                app.terminate()
            }
        }
    }

    func testHowShouldItFitFromABrandsPage() {
        let app = mySizes()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 10))
        search.tap()
        search.typeText("glamorise")
        let row = element(app, "mySizesRow-glamorise")
        XCTAssertTrue(row.waitForExistence(timeout: 10))
        row.tap()
        let link = app.buttons["mySizesBrandFitGuide"]
        XCTAssertTrue(link.waitForExistence(timeout: 15), "under its Why")
        reveal(app, link)
        link.tap()
        XCTAssertTrue(element(app, "fitGuide").waitForExistence(timeout: 10), "the screen")
    }

    func testTheShapeGuideChoosesChangesAndClears() {
        for appearance in ["light", "dark"] {
            for (name, look) in [("default", [String]()), ("largest", Self.largest)] {
                let app = mySizes(["-appearance", appearance] + look)
                let size = app.staticTexts["mySizesYourSize"].label
                let entry = app.buttons["mySizesShapeGuide"]
                reveal(app, entry)
                XCTAssertEqual(entry.label, "Breast shape guide")
                entry.tap()
                XCTAssertTrue(element(app, "shapeGuide").waitForExistence(timeout: 10), "the list")
                // Phase 520 (item 4): RULEBOOK words E27.
                XCTAssertEqual(element(app, "shapeTop").label, "Your size doesn't change here. This guide only helps with styles.")
                let close = element(app, "shapeRow-close")
                reveal(app, close)
                XCTAssertEqual(close.label, "Close-set. Breasts sit close together, with little or no gap.")
                keep(app, "shape-guide-\(appearance)-\(name)")
                close.tap()
                let choose = app.buttons["shapeChoose"]
                reveal(app, choose)
                XCTAssertEqual(choose.label, "This is closest to me: Close-set")
                choose.tap()
                XCTAssertTrue(element(app, "shapeCardChosen").waitForExistence(timeout: 5), "Your choice")
                keep(app, "shape-card-chosen-\(appearance)-\(name)")
                app.navigationBars.buttons.firstMatch.tap()
                let chosen = element(app, "shapeRow-close")
                // Phase 471: her choice moves to the top, which can be above the screen at the largest text.
                reveal(app, chosen, up: false)
                XCTAssertTrue(chosen.waitForExistence(timeout: 5))
                XCTAssertEqual(chosen.label, "Close-set. Breasts sit close together, with little or no gap. Your choice.")

                // Changed: one at a time.
                let side = element(app, "shapeRow-side")
                reveal(app, side)
                side.tap()
                let chooseSide = app.buttons["shapeChoose"]
                reveal(app, chooseSide)
                chooseSide.tap()
                XCTAssertTrue(element(app, "shapeCardChosen").waitForExistence(timeout: 5))
                app.navigationBars.buttons.firstMatch.tap()
                reveal(app, element(app, "shapeRow-side"), up: false)
                XCTAssertEqual(element(app, "shapeRow-side").label, "Side-set, or east-west. Breasts point outward, with a clear gap in the center. Your choice.")
                // Phase 471 (run 107, the iPhone at the largest text): Close-set is back below Side-set, under the screen.
                reveal(app, element(app, "shapeRow-close"))
                XCTAssertEqual(element(app, "shapeRow-close").label, "Close-set. Breasts sit close together, with little or no gap.")

                // Cleared with "Not sure".
                // Phase 533 (full run 46374365685, the iPhone at the largest text: line 175 read "... Your choice." after the
                // tap; the pre-run review read it as a tap that never took, "Not sure" reached at the bottom edge under the tab
                // bar): the clear is waited for, and "Not sure" tapped once more only if it never took (choosing nothing twice
                // is the same as once). The row's words are then checked exactly as before.
                let notSure = app.buttons["shapeNotSure"]
                let cleared = "Side-set, or east-west. Breasts point outward, with a clear gap in the center."
                // Phase 537's first copy run (its pre-run review): "Not sure" lifted clear of the tab bar before each tap.
                reveal(app, notSure)
                clearOfTabBar(app, notSure)
                notSure.tap()
                reveal(app, element(app, "shapeRow-side"), up: false)
                if !waitForLabel(element(app, "shapeRow-side"), cleared, timeout: 10) {
                    reveal(app, notSure)
                    clearOfTabBar(app, notSure)
                    notSure.tap()
                    reveal(app, element(app, "shapeRow-side"), up: false)
                    _ = waitForLabel(element(app, "shapeRow-side"), cleared, timeout: 10)
                }
                XCTAssertEqual(element(app, "shapeRow-side").label, cleared)

                // Her size never changes.
                app.navigationBars.buttons.firstMatch.tap()
                reveal(app, app.staticTexts["mySizesYourSize"], up: false)
                XCTAssertEqual(app.staticTexts["mySizesYourSize"].label, size, "her size is the same")
                app.terminate()
            }
        }
    }

    /// Dan's review: each style its own card, a shared reason once, "Fit the bigger side" a tip above the cards.
    func testAStyleCardAndTheTip() {
        let app = mySizes()
        reveal(app, app.buttons["mySizesShapeGuide"])
        app.buttons["mySizesShapeGuide"].tap()
        let uneven = element(app, "shapeRow-uneven")
        reveal(app, uneven)
        uneven.tap()
        XCTAssertEqual(element(app, "shapeCardTip").label, "Fit the bigger side.")
        XCTAssertTrue(element(app, "shapeCardStyle-Stretchy top edge").exists)
        XCTAssertTrue(element(app, "shapeCardStyle-Removable pad").exists)
        XCTAssertFalse(element(app, "shapeCardStyle-Fit the bigger side").exists, "a tip, not a card")
        keep(app, "shape-card-asymmetric")
    }

    func testDeleteMySavedDataClearsTheShape() {
        let app = mySizes()
        reveal(app, app.buttons["mySizesShapeGuide"])
        app.buttons["mySizesShapeGuide"].tap()
        let round = element(app, "shapeRow-round")
        XCTAssertTrue(round.waitForExistence(timeout: 10))
        round.tap()
        reveal(app, app.buttons["shapeChoose"])
        app.buttons["shapeChoose"].tap()
        XCTAssertTrue(element(app, "shapeCardChosen").waitForExistence(timeout: 5))
        app.navigationBars.buttons.firstMatch.tap()
        app.navigationBars.buttons.firstMatch.tap()
        reveal(app, app.buttons["mySizesEdit"], up: false)
        app.buttons["mySizesEdit"].tap()
        let delete = element(app, "mySizesDelete")
        reveal(app, delete)
        delete.tap()
        delete.tap()
        let form = element(app, "mySizesUnderbust")
        XCTAssertTrue(form.waitForExistence(timeout: 15), "everything is gone, her measurements with it")
        // Phase 471: typed once the field has focus (WebFieldTyping.swift), as MySizesUITests learned to.
        form.tapAndType("32", in: app)
        element(app, "mySizesBust").tapAndType("38", in: app)
        let save = element(app, "mySizesSave")
        reveal(app, save)
        save.tap()
        XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        reveal(app, app.buttons["mySizesShapeGuide"])
        app.buttons["mySizesShapeGuide"].tap()
        XCTAssertEqual(element(app, "shapeRow-round").label, "Round. About even fullness, top and bottom.", "no shape stays chosen")
    }

    func testTheScreensInLandscape() {
        XCUIDevice.shared.orientation = .landscapeLeft
        let app = mySizes()
        reveal(app, app.buttons["mySizesFitGuide"])
        app.buttons["mySizesFitGuide"].tap()
        XCTAssertTrue(element(app, "fitGuide").waitForExistence(timeout: 10))
        keep(app, "fit-guide-landscape")
        app.navigationBars.buttons.firstMatch.tap()
        reveal(app, app.buttons["mySizesShapeGuide"])
        app.buttons["mySizesShapeGuide"].tap()
        XCTAssertTrue(element(app, "shapeGuide").waitForExistence(timeout: 10))
        keep(app, "shape-guide-landscape")
    }

    // MARK: Dan, 2026-11-05: in the app, the guides can't be hidden

    func testHomeHasBothGuides() {
        for appearance in ["light", "dark"] {
            for (name, look) in [("default", [String]()), ("largest", Self.largest)] {
                let app = launch(["-myBody", "32/38", "-appearance", appearance] + look + Self.flagOff, tab: "home")
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
                let fit = app.buttons["homeFitGuide"]
                reveal(app, fit)
                XCTAssertEqual(fit.label, "How should a bra fit?")
                keep(app, "home-guides-\(appearance)-\(name)")
                fit.tap()
                XCTAssertTrue(element(app, "fitGuide").waitForExistence(timeout: 10), "the fit screen")
                app.navigationBars.buttons.firstMatch.tap()
                let shape = app.buttons["homeShapeGuide"]
                XCTAssertTrue(shape.waitForExistence(timeout: 10), "back on Home")
                reveal(app, shape)
                XCTAssertEqual(shape.label, "Breast shape guide")
                shape.tap()
                XCTAssertTrue(element(app, "shapeGuide").waitForExistence(timeout: 10), "the shape guide")
                app.navigationBars.buttons.firstMatch.tap()
                XCTAssertTrue(app.buttons["homeShapeGuide"].waitForExistence(timeout: 10), "back on Home")
                app.terminate()
            }
        }
    }

    /// Under the job cards (Phase 502: "Shop online" first), side by side and the same height at the usual text. The no-scrolling check on the
    /// smallest iPhone is in the screens step, the one run that has it (AppPolish464UITests testScreensForDan).
    func testHomeGuidesSitUnderStartShopping() {
        let app = launch(["-myBody", "32/38"] + Self.flagOff, tab: "home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home")
        let start = app.buttons["homeStartShopping"]
        let fit = app.buttons["homeFitGuide"]
        let shape = app.buttons["homeShapeGuide"]
        reveal(app, shape)
        if app.windows.firstMatch.frame.width >= 700 {
            // Phase 502 (round 3): the iPad's Home in two columns, the guides at the top of the right one.
            XCTAssertGreaterThan(fit.frame.minX, start.frame.maxX, "the iPad: the guides in the right column, beside the cards")
        } else {
            XCTAssertGreaterThan(fit.frame.minY, start.frame.maxY, "below Shop online")
        }
        XCTAssertEqual(fit.frame.minY, shape.frame.minY, accuracy: 1, "side by side")
        XCTAssertEqual(fit.frame.height, shape.frame.height, accuracy: 1, "the same height")
        XCTAssertLessThan(fit.frame.maxX, shape.frame.minX, "the first beside the second")
    }

    func testTheShopCardShowsHowShouldItFit() {
        for appearance in ["light", "dark"] {
            let app = launch(["-shopFixture", "amazon-B00DS4V7HU", "-shopBody", "32/38", "-appearance", appearance], tab: "shop")
            let bar = element(app, "shopSizeBar")
            XCTAssertTrue(bar.waitForExistence(timeout: 30), "the size bar")
            let answered = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", "Match"), object: bar)
            XCTAssertEqual(XCTWaiter().wait(for: [answered], timeout: 120), .completed, "the bar shows her size")
            // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
            XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the card; the bar says: \(bar.label)")
            let row = app.webViews.buttons["How should a bra fit?"]
            XCTAssertTrue(row.waitForExistence(timeout: 15), "the row, with \"Why\" closed")
            reveal(app, row)
            keep(app, "shop-card-row-\(appearance)")
            row.tap()
            XCTAssertTrue(app.webViews.staticTexts["The band rides up in the back"].waitForExistence(timeout: 10), "the screen, in place")
            app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Back")).firstMatch.tap()
            XCTAssertTrue(app.webViews.buttons["How should a bra fit?"].waitForExistence(timeout: 10), "back on the card")
            app.terminate()
        }
    }

    /// Dan, ANSWERS_470_WORDS: the links stay inside "Why" in the app too. With no shape chosen, the plain one.
    func testTheShopCardsWhyHasTheShapeGuide() {
        let app = launch(["-shopFixture", "amazon-B00DS4V7HU", "-shopBody", "32/38"], tab: "shop")
        let bar = element(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "the size bar")
        let answered = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", "Match"), object: bar)
        XCTAssertEqual(XCTWaiter().wait(for: [answered], timeout: 120), .completed, "the bar shows her size")
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the card; the bar says: \(bar.label)")
        let why = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Why ")).firstMatch
        XCTAssertTrue(why.waitForExistence(timeout: 15), "Why")
        why.tap()
        let link = app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Breast shape guide")).firstMatch
        XCTAssertTrue(link.waitForExistence(timeout: 10), "the plain link inside Why")
        XCTAssertFalse(app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Your shape")).firstMatch.exists, "no shape named before she chooses")
        reveal(app, link)
        keep(app, "why-shape-guide")
        link.tap()
        XCTAssertTrue(app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Close-set.")).firstMatch.waitForExistence(timeout: 10), "the list, in place")
    }

    /// The same fix as the pickers: each box says its name once.
    func testTheMeasurementFieldsSayTheirNameOnce() {
        let app = launch(["-myBody", "32/38"] + Self.flagOff, tab: "home")
        XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
        reveal(app, app.buttons["homeUpdate"])
        app.buttons["homeUpdate"].tap()
        let underbust = app.textFields["mySizesUnderbust"]
        let bust = app.textFields["mySizesBust"]
        XCTAssertTrue(underbust.waitForExistence(timeout: 15), "the form")
        XCTAssertEqual([underbust.label, bust.label], ["Underbust", "Bust"], "each box has its name")
        XCTAssertFalse(app.staticTexts["Underbust"].exists, "the title beside it is hidden from VoiceOver")
        XCTAssertFalse(app.staticTexts["Bust"].exists, "the title beside it is hidden from VoiceOver")
    }

    // MARK: Dan's addendum, 2026-11-05: choosing feels like it mattered, honestly

    private func yourShape(_ app: XCUIApplication, id: String) -> XCUIElement {
        let row = app.buttons[id]
        // Phase 471 (before run 108): My sizes is a List, which draws a row only on screen, and at the largest text its
        // guides sit below an iPhone's; so the screen is waited for, the row scrolled to, and then it must be there.
        let screen = app.staticTexts[id == "homeShapeGuide" ? "homeYourSize" : "mySizesYourSize"]
        XCTAssertTrue(row.waitForExistence(timeout: 5) || screen.waitForExistence(timeout: 60), id)
        reveal(app, row)
        XCTAssertTrue(row.exists && row.isHittable, id)
        return row
    }

    func testYourShapeShowsInEveryPlace() {
        // Home: "Your shape" and her shape's name, no styles line (Dan, ANSWERS_470_WORDS); My sizes keeps the styles.
        let homeSpoken = "Your shape: Close-set"
        let spoken = "Your shape: Close-set. Styles that often suit you: Plunge and other low-center styles"
        for appearance in ["light", "dark"] {
            for (name, look) in [("default", [String]()), ("largest", Self.largest)] {
                let home = launch(["-myBody", "32/38", "-shapeSeed", "close", "-appearance", appearance] + look + Self.flagOff, tab: "home")
                let size = home.staticTexts["homeYourSize"]
                XCTAssertTrue(size.waitForExistence(timeout: 60))
                let was = size.label
                let tile = yourShape(home, id: "homeShapeGuide")
                XCTAssertEqual(tile.label, homeSpoken, "read once, whole")
                if name == "default" {
                    let fit = home.buttons["homeFitGuide"]
                    XCTAssertEqual(fit.frame.minY, tile.frame.minY, accuracy: 1, "still side by side")
                    XCTAssertLessThan(fit.frame.maxX, tile.frame.minX, "How should it fit? first")
                }
                keep(home, "home-your-shape-\(appearance)-\(name)")
                tile.tap()
                XCTAssertTrue(element(home, "shapeCard").waitForExistence(timeout: 10), "it opens her card")
                XCTAssertTrue(element(home, "shapeCardChosen").exists, "marked")
                home.navigationBars.buttons.firstMatch.tap()
                XCTAssertTrue(element(home, "shapeGuide").waitForExistence(timeout: 10), "Back: the list")
                // Phase 471 (run 107, the iPhone at the largest text): Round is below the screen, where the list draws no
                // row, so the order is read from the list itself: her shape is the first row under the guide's top line.
                let firstRow = home.collectionViews["shapeGuide"].cells.element(boundBy: 1)
                XCTAssertTrue(firstRow.descendants(matching: .any).matching(identifier: "shapeRow-close").firstMatch.exists, "her shape on top")
                keep(home, "shape-guide-chosen-\(appearance)-\(name)")
                home.navigationBars.buttons.firstMatch.tap()
                XCTAssertEqual(home.staticTexts["homeYourSize"].label, was, "her size is the same")
                home.terminate()

                let sizes = launch(["-myBody", "32/38", "-shapeSeed", "close", "-appearance", appearance] + look + Self.flagOff, tab: "mysizes")
                XCTAssertEqual(yourShape(sizes, id: "mySizesShapeGuide").label, spoken, "the same summary")
                keep(sizes, "mysizes-your-shape-\(appearance)-\(name)")
                sizes.terminate()
            }
        }
    }

    func testNotSureAndDeleteReturnThePlainPlaces() {
        let app = launch(["-myBody", "32/38", "-shapeSeed", "close"] + Self.flagOff, tab: "home")
        yourShape(app, id: "homeShapeGuide").tap()
        let notSure = app.buttons["shapeCardNotSure"]
        XCTAssertTrue(notSure.waitForExistence(timeout: 10))
        reveal(app, notSure)
        notSure.tap()
        app.navigationBars.buttons.firstMatch.tap()
        XCTAssertTrue(element(app, "shapeGuide").waitForExistence(timeout: 10))
        app.navigationBars.buttons.firstMatch.tap()
        XCTAssertEqual(yourShape(app, id: "homeShapeGuide").label, "Breast shape guide", "Not sure: plain on Home")
        app.terminate()

        let deleted = launch(["-myBody", "32/38", "-shapeSeed", "close"] + Self.flagOff, tab: "mysizes")
        XCTAssertEqual(yourShape(deleted, id: "mySizesShapeGuide").label.hasPrefix("Your shape: Close-set."), true)
        reveal(deleted, deleted.buttons["mySizesEdit"], up: false)
        deleted.buttons["mySizesEdit"].tap()
        let delete = element(deleted, "mySizesDelete")
        reveal(deleted, delete)
        delete.tap()
        delete.tap()
        let form = element(deleted, "mySizesUnderbust")
        XCTAssertTrue(form.waitForExistence(timeout: 15), "everything is gone")
        form.tapAndType("32", in: deleted)
        element(deleted, "mySizesBust").tapAndType("38", in: deleted)
        let save = element(deleted, "mySizesSave")
        reveal(deleted, save)
        save.tap()
        XCTAssertEqual(yourShape(deleted, id: "mySizesShapeGuide").label, "Breast shape guide", "Delete: plain in My sizes")
    }

    func testTheConfirmationWhenChoosing() {
        for extra in [[String](), ["-UIAccessibilityReduceMotionEnabled", "YES"]] {
            let app = mySizes(extra)
            reveal(app, app.buttons["mySizesShapeGuide"])
            app.buttons["mySizesShapeGuide"].tap()
            let close = element(app, "shapeRow-close")
            XCTAssertTrue(close.waitForExistence(timeout: 10))
            reveal(app, close)
            close.tap()
            let choose = app.buttons["shapeChoose"]
            reveal(app, choose)
            choose.tap()
            let saved = element(app, "shapeSavedLine")
            XCTAssertTrue(saved.waitForExistence(timeout: 5), "the line")
            XCTAssertEqual(saved.label, "Saved. Your styles are now on Home and My sizes.")
            XCTAssertEqual(app.descendants(matching: .any).matching(identifier: "shapeSavedLine").count, 1, "read once")
            XCTAssertTrue(element(app, "shapeCardChosen").exists, "the button turned into Your choice")
            XCTAssertFalse(app.buttons["shapeChoose"].exists)
            keep(app, "shape-confirmation\(extra.isEmpty ? "" : "-reduce-motion")")
            app.terminate()
        }
    }

    func testTheCardsWhyNamesYourShape() {
        let app = launch(["-shopFixture", "amazon-B00DS4V7HU", "-shopBody", "32/38", "-shapeSeed", "close"], tab: "shop")
        let bar = element(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "the size bar")
        let answered = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", "Match"), object: bar)
        XCTAssertEqual(XCTWaiter().wait(for: [answered], timeout: 120), .completed, "the bar shows her size")
        // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
        XCTAssertTrue(bar.measuredOpenCard(app.buttons["shopCardDone"]), "the card; the bar says: \(bar.label)")
        let why = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Why ")).firstMatch
        XCTAssertTrue(why.waitForExistence(timeout: 15), "Why")
        why.tap()
        let line = app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Your shape: Close-set. See the styles that often suit you")).firstMatch
        XCTAssertTrue(line.waitForExistence(timeout: 10), "the reminder, the same shape the app holds")
        keep(app, "why-your-shape")
        line.tap()
        XCTAssertTrue(app.webViews.staticTexts["Your choice"].waitForExistence(timeout: 10), "her card")
    }

    func testBoughtItOnASavedBra() {
        let app = launch(["-savedSeed", "2", "-myBody", "32/38"], tab: "saved")
        let line = app.buttons["savedBrasBoughtIt-0"]
        XCTAssertTrue(line.waitForExistence(timeout: 30), "the line")
        reveal(app, line)
        XCTAssertTrue(line.label.hasSuffix("? Tell us how it fit."), line.label)
        line.tap()
        let lead = element(app, "savedBrasBoughtItLead-0")
        XCTAssertTrue(lead.waitForExistence(timeout: 5), "it opens")
        // Phase 520 (the pre-run review, item 5): the shipped app, the flag on (RULEBOOK words N3).
        XCTAssertEqual(lead.label, "Opens an email to Measured Size with this item's details, the size shown and your browser's name. Nothing is sent until you send it.")
        XCTAssertTrue(app.switches["savedBrasBoughtItMeasurements-0"].exists, "her measurements only with the box")
        XCTAssertTrue(app.buttons["savedBrasBoughtItWrite-0"].exists, "Write the email")
        keep(app, "saved-bought-it")
    }
}
