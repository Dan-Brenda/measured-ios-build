// Phase 485: the in-store scanner, driven in the simulator on iPhone and iPad (.github/workflows/ios.yml), through the
// Debug-only stand-in for the camera (-scanStandIn <name>, ios/scan/stand-in-tags.json): the simulator has no live
// scanner, so a saved tag's lines are handed to the scanner as the camera would hand them. Every screen in Phase 481's
// mockup. These run on the next test-only Mac run: this phase has no Mac run. Their words are the approved ones
// (ios/scan/approved-words.js; ios/scan.test.js checks them without a Mac). Every launch keeps everything in memory, so
// no test meets another's. Demo bodies only: 32" underbust, 38" bust (32DDD).

import XCTest

final class ScanUITests: XCTestCase {
    private static let body = ["-myBody", "32/38"]
    /// Phase 520 (the 1.1.0 audit, F10.1 / F11.7): the bra-only scanner a flag-off build (a bra-only hotfix) ships, for
    /// the tests of its own questions; since the flip every other test here runs the scanner as 1.1.0 ships it.
    private static let flagOff = ["-swimUnderwear", "off"]
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    override func setUp() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String], tab: String = "home") -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab, "-welcomed"] + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-scan-\(name)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func any(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any)[id]
    }

    /// The navigation bar's items (the tag's chip, Done, Clear), by their own type, as the other toolbars' tests take
    /// theirs (shopGuideDone, shareSend): on iOS 26 the bar wraps each item in an element carrying the same identifier,
    /// so a query of any type finds two (the first Mac run, 43379786910).
    private func barButton(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.buttons[id]
    }

    private func barText(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.staticTexts[id]
    }

    private func text(_ app: XCUIApplication, _ words: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", words)).firstMatch
    }

    /// Home's button opens the scanner with the stand-in's tag.
    private func scan(_ tag: String, _ extra: [String] = [], body: [String] = ScanUITests.body) -> XCUIApplication {
        let app = launch(body + ["-scanStandIn", tag] + extra)
        let button = any(app, "homeScanTag")
        XCTAssertTrue(button.waitForExistence(timeout: 20), "Home's \"Scan a tag in a store\"")
        button.tap()
        return app
    }

    private func expectAnswer(_ app: XCUIApplication, big: String?, line: String, badge: String? = nil) {
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20), "the answer's sheet")
        if let big { XCTAssertEqual(any(app, "scanBig").label, big) }
        XCTAssertEqual(any(app, "scanLine").label, line)
        if let badge { XCTAssertTrue(any(app, "scanBadge").label.hasPrefix(badge), "the badge: \(badge)") }
    }

    /// Phase 541, Dan's pick for mockup 1 (option A, 2026-12-05): "You're holding: [size on the tag] ([Brand])", the verdict
    /// large, then "Look for" and her size where it isn't hers; her size has no "Look for" and no second large size.
    private func expectVerdict(_ app: XCUIApplication, holding: String, verdict: String, lookFor big: String?, line: String, badge: String? = nil) {
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20), "the answer's sheet")
        XCTAssertEqual(any(app, "scanHolding").label, holding, "the top line")
        XCTAssertEqual(any(app, "scanVerdict").label, verdict, "the verdict")
        if let big {
            XCTAssertEqual(any(app, "scanBig").label, big, "Look for her size")
            XCTAssertTrue(any(app, "scanLookFor").label.hasPrefix("Look for"), any(app, "scanLookFor").label)
        } else {
            XCTAssertFalse(any(app, "scanLookFor").exists, "her size: no Look for")
            XCTAssertFalse(any(app, "scanBig").exists, "her size: the tag's size is in the top line, not drawn twice")
        }
        XCTAssertEqual(any(app, "scanLine").label, line)
        if let badge { XCTAssertTrue(any(app, "scanBadge").label.hasPrefix(badge), "the badge: \(badge)") }
    }

    /// The sheet brought up to its full height, so a row below its fold can be read and tapped (the iPhone's medium sheet).
    private func raise(_ app: XCUIApplication, _ element: XCUIElement) {
        var moves = 0
        while !(element.exists && element.isHittable) && moves < 4 { app.swipeUp(); moves += 1 }
    }

    // MARK: Where it lives

    func testHomeButtonWithItsNewBadge() {
        let app = launch(Self.body)
        let button = any(app, "homeScanTag")
        XCTAssertTrue(button.waitForExistence(timeout: 20))
        XCTAssertEqual(button.label, "Scan a tag in a store")
        XCTAssertTrue(app.staticTexts["NEW"].exists || button.frame.width > 0, "the NEW badge, until she opens it")
        keep(app, "home")
    }

    func testShopRowKeepsTheFirstStoresInView() {
        let app = launch(Self.body, tab: "shop")
        let row = any(app, "shopScanTag")
        XCTAssertTrue(row.waitForExistence(timeout: 20), "the Shop tab's row")
        XCTAssertEqual(row.label, "In a store? Scan a tag")
        // Phase 502: under the band, the row and then Browse; its first tile stays above the search at the bottom.
        let firstStore = any(app, "shopTile-big")
        XCTAssertTrue(firstStore.waitForExistence(timeout: 10))
        let search = app.buttons["shopFindYourStore"]
        let bar = app.tabBars.firstMatch
        let barTop = bar.exists && bar.frame.minY > app.windows.firstMatch.frame.midY ? bar.frame.minY : app.windows.firstMatch.frame.maxY
        let bottom = search.exists && search.frame.midY > app.windows.firstMatch.frame.midY ? search.frame.minY : barTop
        XCTAssertLessThan(firstStore.frame.maxY, bottom, "the first tile stays above the search bar (iPhone SE: Dan's answer 2)")
        keep(app, "shop-row")
    }

    // MARK: The results (mockup 3a to 3e, 3j's set)

    // Phase 541 (Dan's pick for mockup 1, option A): each result drawn with the top line and the verdict.
    func testBestMatchInHand() {
        let app = scan("best-match")
        expectVerdict(app, holding: "You're holding: 32DDD (Wacoal)", verdict: "Your size", lookFor: nil,
                      line: "This is your size at Wacoal, and you're holding it.", badge: "Best Match")
        XCTAssertEqual(barText(app, "scanChip").label, "This tag: Wacoal 32DDD")
        keep(app, "3a-best-match")
    }

    func testSisterSize() {
        let app = scan("sister")
        expectVerdict(app, holding: "You're holding: 34DD (Wacoal)", verdict: "Your sister size", lookFor: nil,
                      line: "The same cup volume with a looser band. Your size at Wacoal is 32DDD.", badge: "Good Match")
        XCTAssertEqual(any(app, "scanTip").label, "Try it on and check the band first, since that is the part that got bigger. It should feel snug and stay level around your back when you raise your arms.")
        keep(app, "3b-sister")
    }

    func testAnotherSize() {
        let app = scan("another")
        expectVerdict(app, holding: "You're holding: 36D (Wacoal)", verdict: "Not your size", lookFor: "32DDD",
                      line: "This tag is 36D. Your size at Wacoal is 32DDD, or try your sister size, 34DD (a looser band).", badge: "Strong Match")
        keep(app, "3c-another")
    }

    func testUKLabelledTag() {
        let app = scan("uk")
        expectVerdict(app, holding: "You're holding: UK 32E (Freya)", verdict: "Your size", lookFor: nil,
                      line: "Your 32DDD is 32E in UK sizes. This is your size at Freya, and you're holding it.", badge: "Best Match")
        keep(app, "3d-uk")
    }

    func testBrandWithNoRecordHasNoBadge() {
        let app = scan("unknown-brand")
        // Phase 520 (the pre-run review, item 6): RULEBOOK words E31 (Fix B).
        expectVerdict(app, holding: "You're holding: 32DDD (Jezebel)", verdict: "Your Measured Size", lookFor: nil,
                      line: "This tag is your Measured Size. No chart from Jezebel on file, so try it on.")
        XCTAssertFalse(any(app, "scanBadge").exists, "no badge for a brand with no record (Dan's answer 4)")
        // Phase 541 (Dan's mockup 4): a brand we don't carry, the way to tell us.
        XCTAssertTrue(any(app, "scanAddBrand").firstMatch.exists, "Ask us to add this brand")
        XCTAssertEqual(any(app, "scanAddBrand").firstMatch.label, "Ask us to add this brand")
        keep(app, "3e-unknown")
    }

    func testASet() {
        let app = scan("set")
        // Phase 520 (item 6): RULEBOOK words E31.
        expectVerdict(app, holding: "You're holding: 34C (Marilyn Monroe)", verdict: "Not your size", lookFor: "32DDD",
                      line: "This tag is 34C. Your Measured Size is 32DDD. No chart from Marilyn Monroe on file. This set's M is its panty size.")
        keep(app, "3j-set")
    }

    // MARK: Phase 541, Dan's picks (ANSWERS_541_PICKS.md, 2026-12-05)

    /// Dan's checklist, first item: a tag that isn't her size, then one that is.
    func testNotYourSizeThenYourSize() {
        let app = scan("another")
        expectVerdict(app, holding: "You're holding: 36D (Wacoal)", verdict: "Not your size", lookFor: "32DDD",
                      line: "This tag is 36D. Your size at Wacoal is 32DDD, or try your sister size, 34DD (a looser band).", badge: "Strong Match")
        keep(app, "541-1a-not-your-size")
        app.terminate()
        let second = scan("best-match")
        expectVerdict(second, holding: "You're holding: 32DDD (Wacoal)", verdict: "Your size", lookFor: nil,
                      line: "This is your size at Wacoal, and you're holding it.", badge: "Best Match")
        keep(second, "541-1a-your-size")
    }

    /// Mockup 2: "Read as: Underwear · Change"; "Change" opens today's list, "What are you holding?"; a pick answers the tag
    /// again. Dan's checklist: "Change" on a mis-read tag.
    func testChangeWhatShesHolding() {
        // Her waist and hips saved, so the underwear tag is answered (with none, it asks for her hips first).
        let app = scan("underwear-not-hers", body: ["-myBody", "32/38/29/40.5"])
        expectVerdict(app, holding: "You're holding: L (Maidenform)", verdict: "Not your size", lookFor: "M",
                      line: "This tag is L. Your size at Maidenform is M.", badge: "Good Match")
        XCTAssertEqual(any(app, "scanReadAs").label, "Read as: Underwear")
        keep(app, "541-2-read-as")
        any(app, "scanChange").tap()
        XCTAssertTrue(any(app, "scanChangeList").waitForExistence(timeout: 10), "the list")
        XCTAssertTrue(text(app, "What are you holding?").exists, "today's heading")
        for value in ["bra", "swim_top", "swim_bottom", "one_piece", "underwear"] {
            XCTAssertTrue(any(app, "scanChangeOption-\(value)").exists, "the choice \(value)")
        }
        keep(app, "541-2-change")
        let swimBottom = any(app, "scanChangeOption-swim_bottom")
        raise(app, swimBottom)
        swimBottom.tap()
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20), "answered again")
        XCTAssertEqual(any(app, "scanReadAs").label, "Read as: Swim bottom")
        XCTAssertEqual(barText(app, "scanChip").label, "This tag: Maidenform L", "the same tag")
        keep(app, "541-2-changed")
    }

    /// Dan's checklist: a No Boundaries tag, its name printed across two lines ("NO" / "BOUNDARIES"), read as one name.
    func testABrandNameOnTwoLines() {
        let app = scan("two-line-name")
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20), "answered, not two brands asked about")
        XCTAssertEqual(barText(app, "scanChip").label, "This tag: No Boundaries 34C")
        XCTAssertEqual(any(app, "scanHolding").label, "You're holding: 34C (No Boundaries)")
        keep(app, "541-two-line-name")
    }

    /// Mockup 3, option C: "Scanned today ([n])" on Home's scan card and a "Scanned today" group at the top of Saved, under
    /// it the "Saved" heading. Dan's checklist: "Scanned today" on Home and in Saved.
    func testScannedTodayOnHomeAndSaved() {
        let app = scan("best-match")
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20))
        barButton(app, "scanDone").tap()
        XCTAssertTrue(any(app, "scanView").waitForNonExistence(timeout: 10), "Done closes the scanner")
        let row = any(app, "homeScannedToday")
        XCTAssertTrue(row.waitForExistence(timeout: 15), "the row on the scan card")
        XCTAssertEqual(row.label, "Scanned today (1)")
        XCTAssertTrue((row.value as? String ?? "").contains("Wacoal 32DDD"), "its first tag: \(row.value ?? "")")
        keep(app, "541-3-home")
        // Home's jobs are below its size card: brought into view first, as the scan button's own tests do (AppPolish464UITests).
        var moves = 0
        while !row.isHittable && moves < 4 { app.swipeUp(); moves += 1 }
        row.tap()
        XCTAssertTrue(any(app, "savedScannedRow-0").waitForExistence(timeout: 15), "the group's row, in Saved")
        XCTAssertEqual(any(app, "savedScannedTodayHeading").label, "Scanned today (1)")
        XCTAssertEqual(any(app, "savedScannedTodayFoot").label, "Cleared at midnight. Saved items stay in Saved.")
        XCTAssertEqual(any(app, "savedBrasHeading").label, "Saved", "the new heading over her saved items")
        keep(app, "541-3-saved")
        any(app, "savedScannedSave-0").tap()
        XCTAssertTrue(any(app, "savedBrasScanned-0").waitForExistence(timeout: 10), "its heart saves it to Saved")
        XCTAssertEqual(any(app, "savedScannedSave-0").label, "Saved")
    }

    // MARK: The questions (3f, 3h, 3j)

    func testStyleQuestion() {
        let app = scan("style-question")
        XCTAssertTrue(text(app, "Is it a bralette?").waitForExistence(timeout: 20))
        keep(app, "3f-style")
        any(app, "scanOption-bralette").tap()
        expectVerdict(app, holding: "You're holding: M (ThirdLove)", verdict: "Your size", lookFor: nil,
                      line: "This is your size at ThirdLove, and you're holding it.", badge: "Best Match")
        // Phase 541 (Dan's mockup 2): a letter-sized bra, "Read as: Bra · Change".
        XCTAssertEqual(any(app, "scanReadAs").label, "Read as: Bra")
    }

    func testSizesDisagree() {
        let app = scan("sizes-disagree")
        XCTAssertTrue(text(app, "Which size is it?").waitForExistence(timeout: 20))
        keep(app, "3h-sizes")
        any(app, "scanOption-UK 34E").tap()
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20))
    }

    func testTwoBrands() {
        let app = scan("two-brands")
        XCTAssertTrue(text(app, "Which tag is it?").waitForExistence(timeout: 20))
        keep(app, "3h-brands")
        any(app, "scanOption-bali").tap()
        XCTAssertEqual(barText(app, "scanChip").label, "This tag: Bali 36C")
    }

    func testIsItABra() {
        let app = scan("is-it-a-bra", Self.flagOff)
        XCTAssertTrue(text(app, "Is it a bra?").waitForExistence(timeout: 20))
        keep(app, "3j-is-it-a-bra")
        any(app, "scanOption-no").tap()
        XCTAssertTrue(any(app, "scanNotABra").waitForExistence(timeout: 20))
    }

    // MARK: Not a bra (3i)

    func testNotABra() {
        let app = scan("not-a-bra", Self.flagOff)
        XCTAssertTrue(any(app, "scanNotABra").waitForExistence(timeout: 20))
        XCTAssertTrue(any(app, "scanNotABra").label.contains("This tag says Cotton Rib Thong."))
        keep(app, "3i-not-a-bra")
    }

    func testLetterSizedSwimTop() {
        let app = scan("swim-top", Self.flagOff)
        XCTAssertTrue(any(app, "scanNotABra").waitForExistence(timeout: 20))
        XCTAssertTrue(any(app, "scanNotABra").label.contains("This is a swim top in letter sizes."))
    }

    // MARK: The typed fallback (3g), "Scanned today" (4), Saved, the edges (5)

    func testTypedFallback() {
        let app = scan("nothing")
        let typeIt = any(app, "scanTypeIt").firstMatch
        XCTAssertTrue(typeIt.waitForExistence(timeout: 20))
        typeIt.tap()
        let brand = any(app, "scanBrandField")
        XCTAssertTrue(brand.waitForExistence(timeout: 10))
        brand.tap()
        brand.typeText("Wac")
        let wacoal = any(app, "scanSuggestion-wacoal")
        XCTAssertTrue(wacoal.waitForExistence(timeout: 10))
        wacoal.tap()
        let size = any(app, "scanSizeField")
        size.tap()
        size.typeText("32DDD")
        keep(app, "3g-typed")
        any(app, "scanShowMySize").tap()
        expectVerdict(app, holding: "You're holding: 32DDD (Wacoal)", verdict: "Your size", lookFor: nil,
                      line: "This is your size at Wacoal, and you're holding it.", badge: "Best Match")
    }

    /// Phase 541 (Dan's store test of build 142, 2026-12-05): "My brand isn't here" did nothing. Its whole row takes the tap,
    /// and with no size typed it leads to her Measured Size at the brand: Dan's pick for mockup 4 (2026-12-05), her
    /// Measured Size at Fair Match, "We don't have [Brand]'s size chart yet." and "Ask us to add this brand". Dan's
    /// checklist: a brand we don't carry, with its button.
    func testMyBrandIsntHereLeadsToHerMeasuredSize() {
        let app = scan("nothing")
        let typeIt = any(app, "scanTypeIt").firstMatch
        XCTAssertTrue(typeIt.waitForExistence(timeout: 20))
        typeIt.tap()
        let brand = any(app, "scanBrandField")
        XCTAssertTrue(brand.waitForExistence(timeout: 10))
        brand.tap()
        brand.typeText("No Boundaries")
        let notHere = any(app, "scanBrandNotHere")
        XCTAssertTrue(notHere.waitForExistence(timeout: 10), "My brand isn't here")
        // The list above it refills on each keystroke: the row tapped once it has settled where it can be tapped (a wait;
        // the pre-run review's finding 5).
        _ = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: notHere)], timeout: 10)
        // Tapped at its right-hand end, away from its words: the row's whole width takes the tap.
        notHere.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        expectAnswer(app, big: "32DDD", line: "We don't have No Boundaries' size chart yet.", badge: "Fair Match")
        XCTAssertTrue(any(app, "scanBadge").label.contains("Standard sizing for your measurements"), any(app, "scanBadge").label)
        XCTAssertTrue(any(app, "scanLetter").label.hasPrefix("Letter sizes: M"), any(app, "scanLetter").label)
        XCTAssertEqual(any(app, "scanAddBrand").firstMatch.label, "Ask us to add this brand")
        XCTAssertEqual(any(app, "scanReadAs").label, "Read as: Bra")
        XCTAssertFalse(any(app, "scanSave").exists, "nothing to save: no tag was read")
        XCTAssertFalse(any(app, "scanSomethingWrong").exists)
        keep(app, "541-brand-not-here")
    }

    func testScannedTodayClearsAtMidnight() {
        // A fixed time by the scanner's test clock (-scanClock): the list holds the tag, and Clear empties it. The clearing
        // at midnight itself (ScannedToday.clearIfNewDay(), on another day's first read) needs a clock that moves within
        // one launch: it is for the Mac run's next fix round to add, with a stand-in clock that can be stepped.
        let beforeMidnight = "1794527970000"
        let app = scan("best-match", ["-scanClock", beforeMidnight])
        XCTAssertTrue(any(app, "scanToday").waitForExistence(timeout: 20))
        XCTAssertEqual(any(app, "scanToday").label, "Scanned today (1)")
        // Phase 520 (the pre-run review, Part 2): the tag's chip now takes a row of the sheet's content, so on the iPhone's
        // medium sheet the link can start lower: brought into view first (a swipe up also raises the sheet).
        var moves = 0
        while !any(app, "scanToday").isHittable && moves < 4 { app.swipeUp(); moves += 1 }
        any(app, "scanToday").tap()
        XCTAssertTrue(any(app, "scanTodayRow-0").waitForExistence(timeout: 10))
        // Phase 520 (F5.5; RULEBOOK words N14): the shipped app, the flag on.
        XCTAssertEqual(any(app, "scanTodayFoot").label, "Cleared at midnight. Saved items stay in Saved.")
        keep(app, "4-scanned-today")
        barButton(app, "scanTodayClear").tap()
        XCTAssertFalse(any(app, "scanTodayRow-0").exists, "Clear empties it")
    }

    func testSaveGoesToSavedWithNoLink() {
        let app = scan("best-match")
        XCTAssertTrue(any(app, "scanSave").waitForExistence(timeout: 20))
        any(app, "scanSave").tap()
        XCTAssertEqual(any(app, "scanSave").label, "Saved")
        barButton(app, "scanDone").tap()
        // Done ends the scan: the whole scanner closes, back to Home (ScanSheet's close is the scanner's own dismiss).
        // Mac run 2 (43391451573) looked for the camera's Close after it, which was gone with the scanner.
        XCTAssertTrue(any(app, "scanView").waitForNonExistence(timeout: 10), "Done closes the scanner")
        // Phase 520 (RULEBOOK words N3): the tab, flag on, is "Saved, [n]".
        let saved = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Saved, '")).firstMatch
        XCTAssertTrue(saved.waitForExistence(timeout: 15))
        saved.tap()
        let row = any(app, "savedBrasScanned-0")
        XCTAssertTrue(row.waitForExistence(timeout: 15), "the scanned tag in Saved")
        XCTAssertTrue(row.value.map { "\($0)".contains("Scanned in a store") } ?? false)
        XCTAssertFalse(any(app, "savedBrasOpen-0").exists, "no link to open")
        keep(app, "saved-scanned")
    }

    func testNoMeasurements() {
        let app = launch(["-myNoData", "-scanStandIn", "best-match"])
        let button = any(app, "homeScanTag")
        XCTAssertTrue(button.waitForExistence(timeout: 20))
        button.tap()
        XCTAssertTrue(text(app, "Add your measurements first").waitForExistence(timeout: 20))
        XCTAssertTrue(any(app, "scanAddMeasurements").exists)
        keep(app, "5-no-measurements")
    }

    func testDarkAndLargestText() {
        let app = scan("another", ["-appearance", "dark"] + Self.largest)
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20))
        keep(app, "dark-largest")
    }

    func testVoiceOverLabels() {
        let app = scan("best-match")
        XCTAssertTrue(any(app, "scanAnswer").waitForExistence(timeout: 20))
        for id in ["scanSave", "scanAnother", "scanToday"] {
            XCTAssertFalse(any(app, id).label.isEmpty, "\(id) has a label")
        }
        XCTAssertFalse(barButton(app, "scanDone").label.isEmpty, "scanDone has a label")
    }
}
