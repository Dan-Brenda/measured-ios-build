// Phase 464 (Dan's brief, app polish for 1.0.6, from his check of build 100 on a mini iPhone
// and a large one, light and dark, 2026-10-25): checked by the 1.0.6 release build's run in
// the simulator (there is no Mac here, so these first run there). Every launch keeps nothing
// on disk (MySizesProbe.swift) and no test reaches a live store (-shopOffline, or a saved page).
//
// Runs 97 to 99 of 1.0.5 failed on tests that assumed an element was on screen, so each test
// here scrolls what it reads into view first, reads labels (never values), and holds at the
// largest text size, where the layout is tightest.
//
//   1. My sizes says a letter once: Victoria's Secret's bralettes and other letter styles,
//      both Curvy XS at 32/38, are one row naming both; no line says "letter-sized" or
//      "This ... style is sold in letter sizes".
//   3. Home's and My sizes' buttons are the full width and equal, one under the other.
//   5. The Nursing chip lists only stores mainly of nursing bras (and Plus and Sports the same).
//   Phase 502 (UX-3+4): Home's two card buttons gave way to the three job cards (each the column's width, the same
//   width as the others) and the chips to the Browse tiles, whose lists hold the same stores; the screens step adds
//   the search opened with nothing typed and About.
//   10. testScreensForDan: every screen Dan named, light and dark, at the default text and the
//       largest, kept as screenshots named for the screen and the device's width
//       (<device>-screen-<screen>-<width>pt-<appearance>-<text>). The workflow runs it after the
//       other tests on the smallest iPhone it can make (an SE or mini size) as well as the Pro
//       Max and the iPad (.github/workflows/ios.yml, "The screens for Dan").
//   2, 4, 6, 7 and 8 (nothing hyphenated, the bar behind the status bar, one monogram, the
//   circles' contrast, the chip row's fade) are in those screenshots, for Dan's eye; their code
//   is checked by ios/ios.test.js.

import XCTest

final class AppPolish464UITests: XCTestCase {
    /// Her favorites and recent stores: Victoria's Secret's monogram ("VS") on Home and as a
    /// Shop tab favorite, where the favorite drew "V" before.
    static let places = #"{"favourites":["victoriassecret","target","kindredbravely"],"recent":["kiki","walmart"],"welcomed":true,"shopped":true}"#
    static let body = "32/38"
    static let fixture = "amazon-B00DS4V7HU"
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
    /// Phase 520 (the 1.1.0 audit, F10.1 / F11.7): since the flip the source's flag is on, so a launch with no argument is the
    /// app as 1.1.0 ships. Home's two guide tiles ("How should a bra fit?" and the Breast shape guide, with Your shape) are the
    /// flag-off Home a bra-only hotfix would ship; the checks of those tiles set the flag off themselves.
    private static let flagOff = ["-swimUnderwear", "off"]

    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String], tab: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab] + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    private func keep(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = "\(device)-\(name)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    /// Scrolls until the element is on screen whole (up, then back down), and says whether it is.
    @discardableResult
    private func bringIntoView(_ app: XCUIApplication, _ target: XCUIElement, tries: Int = 10) -> Bool {
        let window = app.windows.firstMatch
        var moves = 0
        while !(target.exists && target.isHittable && window.frame.contains(target.frame)) && moves < tries { app.swipeUp(); moves += 1 }
        moves = 0
        while !(target.exists && target.isHittable && window.frame.contains(target.frame)) && moves < tries { app.swipeDown(); moves += 1 }
        return target.exists && target.isHittable
    }

    /// Phase 522 (the 1.1.0 TestFlight run #135, 45798164882, the iPad at the largest text): the Plus size tile was on
    /// screen and hittable, but its middle lay under "Find your store", the Shop home's own bar along the bottom (the
    /// stores scroll under it, ShopHomeView's safeAreaInset), so the tap meant for the tile opened the search. Before a
    /// tile is tapped its frame is kept clear of the bar's, with the bar's 8-point band of page above it (12 points'
    /// room): the page is dragged up from just above the bar, in the page's margin left of the tiles (a drag that starts
    /// on a row can open it, Phase 520's focused run 45546054892), slowly and held at the end so it doesn't coast, by what
    /// the tile still overlaps and a margin, four times at most. True when the tile is clear and hittable.
    private func clearOfFindYourStore(_ app: XCUIApplication, _ tile: XCUIElement) -> Bool {
        let bar = app.buttons["shopFindYourStore"]
        func covered() -> Bool { bar.exists && tile.frame.maxY > bar.frame.minY - 12 && tile.frame.minY < bar.frame.maxY }
        var lifts = 0
        while tile.exists && covered() && lifts < 4 {
            let window = app.windows.firstMatch
            let origin = window.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
            // Halfway between the window's edge and the tiles' grid ("Shopping for" and Browse), whichever column the
            // tile is in: the page's margin (about 41 points on the iPad, 8 on the iPhone).
            let grid = element(app, "shopBrowse")
            let left = grid.exists ? grid.frame.minX : tile.frame.minX
            let x = max(window.frame.minX + 8, (window.frame.minX + left) / 2)
            let startY = bar.frame.minY - 24
            let lift = tile.frame.maxY - (bar.frame.minY - 12) + 48
            origin.withOffset(CGVector(dx: x, dy: startY))
                .press(forDuration: 0.05, thenDragTo: origin.withOffset(CGVector(dx: x, dy: max(startY - lift, window.frame.minY + 60))),
                       withVelocity: .slow, thenHoldForDuration: 0.3)
            lifts += 1
        }
        return tile.exists && tile.isHittable && !covered()
    }

    /// My sizes, a brand opened by its search.
    private func openBrand(_ app: XCUIApplication, search: String, id: String) {
        XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60), "My sizes worked out her sizes")
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "My sizes' search")
        field.tap()
        field.typeText(search)
        let row = element(app, "mySizesRow-\(id)")
        XCTAssertTrue(row.waitForExistence(timeout: 15), "\(id) found by its search")
        // Phase 520 (Dan's answer 3, 2026-11-24): with the flag on, the list's Bras / Swim / Underwear picker and its
        // heading sit above the results, and at the largest text the result's top was under the keyboard (full run 2,
        // 45529937477: a tap there typed a letter, "victoriaT"). The app now scrolls the first result to the top as she
        // types, so its top is above the keyboard, with nothing done here.
        let keyboard = app.keyboards.firstMatch
        usleep(800_000)
        if keyboard.exists {
            XCTAssertLessThan(row.frame.minY + 12, keyboard.frame.minY, "\(id)'s row starts above the keyboard (row at \(Int(row.frame.minY)), keyboard at \(Int(keyboard.frame.minY)))")
        }
        // Phase 465: at the largest text a brand's row can be taller than the space above the keyboard (Victoria's
        // Secret's, its name and two sizes stacked), so its middle sits under the keyboard; it is tapped near its
        // top, which is just under the search field (a row whose top isn't on screen is tapped as before).
        if app.windows.firstMatch.frame.contains(CGPoint(x: row.frame.midX, y: row.frame.minY + 12)) {
            row.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0)).withOffset(CGVector(dx: 0, dy: 12)).tap()
        } else {
            row.tap()
        }
        XCTAssertTrue(element(app, "mySizesWhyTitle").waitForExistence(timeout: 30) || element(app, "mySizesLetters").waitForExistence(timeout: 5), "\(id)'s page")
    }

    // MARK: 1. A letter said once

    /// At 32/38 Victoria's Secret's bralettes and its other letter styles are both Curvy XS,
    /// Strong Match: one row naming both, the chart's words once, and no "letter-sized".
    func testLetterStylesSaidOnceOnABrandPage() {
        let app = launch(["-myBody", Self.body] + Self.largest, tab: "mysizes")
        openBrand(app, search: "victoria", id: "victorias_secret")
        let letters = element(app, "mySizesLetters")
        XCTAssertTrue(bringIntoView(app, letters, tries: 14), "the letter row, scrolled into view")
        XCTAssertTrue(letters.label.contains("Bralettes and other letter styles"), "one row names both styles: \(letters.label)")
        XCTAssertTrue(letters.label.contains("Curvy XS"), "her letter, once: \(letters.label)")
        let why = element(app, "mySizesLettersWhy")
        XCTAssertTrue(bringIntoView(app, why), "the letter's reason")
        XCTAssertEqual(why.label, "The brand's own size chart puts your size in its Curvy XS.", "the chart's own words, said once")
        for words in ["letter-sized", "sold in letter sizes", "Other letter-sized styles"] {
            let found = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", words))
            XCTAssertEqual(found.count, 0, "no line says \"\(words)\"")
        }
        // Phase 465 (runs 101 and 102 counted 3 lines containing "Curvy XS" on both simulators, the third on the page
        // itself: XCTest lists the parts of a combined row as its children, so the row "Bralettes and other letter
        // styles, Curvy XS, Strong Match" carries its size, a text "Curvy XS", beneath it; the app's own log of run 102
        // shows the three). Checked as what "said once" means, on the page, which must hold the letter row and its
        // reason so nothing passes by reading nothing: the letter shown as a size exactly once (a second style's row
        // would show it again), the reason naming it once, and no second style's row.
        let page = element(app, "mySizesBrandPage")
        XCTAssertTrue(page.exists, "the brand's page")
        let onPage = page.descendants(matching: .any)
        XCTAssertTrue(onPage["mySizesLetters"].exists && onPage["mySizesLettersWhy"].exists, "the page holds the letter row and its reason")
        XCTAssertEqual(onPage.matching(NSPredicate(format: "label == %@", "Curvy XS")).count, 1,
                       "Curvy XS shown as a size once, not again for a second style")
        XCTAssertEqual(onPage.matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", "The brand's own size chart", "Curvy XS")).count, 1,
                       "the chart's words for it once")
        XCTAssertEqual(onPage.matching(NSPredicate(format: "label == %@", "Other letter styles")).count, 0, "no second letter style's row")
        keep(app, "letters-said-once-largest-text")
    }

    // MARK: 3. Equal buttons

    /// Home's three job cards (Phase 502) and My sizes' two buttons: each the full width, the same width as the others,
    /// one over the other, their names; at the largest text and the default.
    func testButtonsAreFullWidthAndEqual() {
        for (size, extra) in [("default", [String]()), ("largest", Self.largest)] {
            let home = launch(["-myBody", Self.body, "-shopOffline", "-shopPlaces", Self.places] + extra, tab: "home")
            XCTAssertTrue(home.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
            let cards = [("homeStartShopping", "Shop online"), ("homeScanTag", "Scan a tag in a store"), ("homeEveryBrand", "Your size at each brand")]
            var frames: [CGRect] = []
            for (id, name) in cards {
                let card = home.buttons[id]
                var moves = 0
                while !(card.exists && card.isHittable) && moves < 8 { home.swipeUp(); moves += 1 }
                XCTAssertTrue(card.exists && card.isHittable, "\(name) on Home (\(size) text)")
                XCTAssertEqual(card.label, name)
                frames.append(card.frame)
            }
            XCTAssertEqual(frames[0].width, frames[1].width, accuracy: 1, "Home's job cards are the same width (\(size) text)")
            XCTAssertEqual(frames[1].width, frames[2].width, accuracy: 1, "Home's job cards are the same width (\(size) text)")
            XCTAssertGreaterThan(frames[0].width, element(home, "homeSizeCard").frame.width - 44, "they run the column's width (\(size) text)")
            // Phase 520 (F10.1): the shipped Home, the flag on: "Your measurements ›" (RULEBOOK 512.11).
            XCTAssertEqual(home.buttons["homeUpdate"].label, "Your measurements", "Your measurements, a link under her size")
            keep(home, "home-buttons-\(size)-text")
            home.terminate()

            let app = launch(["-myBody", Self.body] + extra, tab: "mysizes")
            XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
            let edit = app.buttons["mySizesEdit"]
            let share = app.buttons["mySizesShare"]
            XCTAssertTrue(bringIntoView(app, edit), "Update measurements in My sizes (\(size) text)")
            XCTAssertTrue(bringIntoView(app, share), "Share my sizes in My sizes (\(size) text)")
            XCTAssertEqual(edit.label, "Update measurements")
            XCTAssertEqual(share.label, "Share my sizes")
            XCTAssertEqual(edit.frame.width, share.frame.width, accuracy: 1, "My sizes' buttons are the same width (\(size) text)")
            XCTAssertGreaterThan(edit.frame.width, app.windows.firstMatch.frame.width * 0.6, "My sizes' buttons run the row's width (\(size) text)")
            keep(app, "mysizes-buttons-\(size)-text")
            app.terminate()
        }
    }

    // MARK: 5. The tiles' lists hold only stores mainly of their kind (Phase 502: the chips became tiles)

    func testTilesListOnlyStoresMainlyOfTheirKind() {
        let app = launch(["-shopOffline", "-shopPlaces", Self.places] + Self.largest, tab: "shop")
        XCTAssertTrue(element(app, "shopBrowse").waitForExistence(timeout: 30), "the tiles")
        // Phase 502: in the tiles' order on screen (Plus size, Sports, Nursing), so each is found scrolling down.
        let cases: [(chip: String, inside: [String], outside: [String])] = [
            ("plus", ["Torrid", "Lane Bryant", "CUUP", "Evelyn & Bobbie", "Elomi"], ["Chantelle", "Knix", "Amoena"]),
            ("sports", ["Nike", "Brooks", "lululemon"], ["Momcozy", "Ingrid & Isabel", "Victoria's Secret"]),
            ("nursing", ["Kindred Bravely", "Momcozy", "Ingrid & Isabel", "Breastfeeding Supply"], ["ThirdLove", "SKIMS", "Nike", "Natori"]),
        ]
        for (chip, inside, outside) in cases {
            let button = app.buttons["shopTile-\(chip)"]
            XCTAssertTrue(bringIntoView(app, button, tries: 12), "the \(chip) tile")
            XCTAssertTrue(clearOfFindYourStore(app, button), "the \(chip) tile clear of Find your store")
            button.tap()
            let filtered = element(app, "shopTileList")
            XCTAssertTrue(filtered.waitForExistence(timeout: 10), "\(chip) opens its list")
            for name in inside {
                let tile = filtered.buttons["shopStore-\(name)"]
                XCTAssertTrue(bringIntoView(app, tile, tries: 12), "\(name) in \(chip)")
            }
            for name in outside {
                XCTAssertFalse(filtered.buttons["shopStore-\(name)"].exists, "\(name) not in \(chip): its range isn't mainly \(chip)")
            }
            keep(app, "tile-\(chip)-largest-text")
            app.navigationBars.buttons.firstMatch.tap()
            XCTAssertTrue(element(app, "shopBrowse").waitForExistence(timeout: 10), "back to the stores")
        }
    }

    // MARK: Phase 485: Phase 464's rule on the smallest iPhone, as a gate

    /// Phase 485 (Dan, 2026-11-13, after Mac run 4, 43450461558): on the smallest iPhone, Home shows "Scan a tag in a
    /// store" and both guides, "How should a bra fit?" and "Breast shape guide" (or "Your shape" and her shape's name,
    /// Side-set's the longest), above the tab bar without scrolling (Phase 464's rule, Phase 470's figures). The
    /// screens step checks this too but is not a gate, so run 4 passed with the guides under the bar. The workflow runs
    /// this test alone on the smallest iPhone, in a step that fails the job. With the other tests on the Pro Max and the
    /// iPad it is skipped; told it is on the smallest iPhone (MEASURED_SMALLEST_IPHONE, from the workflow's
    /// TEST_RUNNER_MEASURED_SMALLEST_IPHONE) and given a wider screen, it fails rather than pass having checked nothing.
    func testHomeGuidesFitTheSmallestIPhone() throws {
        let smallest = ProcessInfo.processInfo.environment["MEASURED_SMALLEST_IPHONE"] == "1"
        // Every look's figures are reported, not only the first to miss.
        continueAfterFailure = true
        let looks: [(String?, String)] = [(nil, "no shape chosen"), ("close", "Your shape (Close-set)"), ("side", "Your shape (Side-set, or east-west), the longest name")]
        for (seed, what) in looks {
            for appearance in ["light", "dark"] {
                let seeded = seed.map { ["-shapeSeed", $0] } ?? []
                // Phase 520 (F10.1): these looks are the flag-off Home's two tiles (a bra-only hotfix), so they say so.
                var arguments: [String] = ["-myBody", Self.body]
                arguments += seeded
                arguments += ["-shopOffline", "-shopPlaces", Self.places, "-appearance", appearance]
                arguments += Self.flagOff
                let home = launch(arguments, tab: "home")
                XCTAssertTrue(home.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home (\(what), \(appearance))")
                let width = home.windows.firstMatch.frame.width
                if width > 375 {
                    if smallest { XCTFail("the workflow's smallest iPhone is \(width) points wide, not 375 or less, so nothing was checked"); return }
                    home.terminate()
                    throw XCTSkip("Phase 464's rule is for the smallest iPhone (375 points or less); this screen is \(width) points wide")
                }
                let bar = home.tabBars.firstMatch
                XCTAssertTrue(bar.exists && bar.frame.minY > 0, "the tab bar (\(what), \(appearance))")
                keep(home, "smallest-home-\(seed ?? "none")-\(Int(width.rounded()))pt-\(appearance)")
                // Phase 502: and the three job cards above them (no Home tile under the tab bar).
                for id in ["homeStartShopping", "homeScanTag", "homeEveryBrand", "homeFitGuide", "homeShapeGuide"] {
                    let tile = element(home, id)
                    XCTAssertTrue(tile.waitForExistence(timeout: 10), "\(id) (\(what), \(appearance))")
                    XCTAssertLessThanOrEqual(tile.frame.maxY, bar.frame.minY, "\(id) above the tab bar, unscrolled (\(what), \(appearance))")
                }
                home.terminate()
            }
        }
        // Phase 513 (SU-10; Dan's home-sizes.png and fit-guides.png): with the swimUnderwear flag on, Home's tab card and
        // one Fit guides row under the jobs (SU-2's row is gone: a size that needs her hips asks for them in the card).
        // Phase 464's rule, now the Fit guides row: the three job cards and the row above the tab bar, on every tab of
        // the card, the tallest with its ask in place. Light only; the looks above are the flag off, as on main.
        let jobs = ["homeStartShopping", "homeScanTag", "homeEveryBrand", "homeFitGuides"]
        let flagOnLooks: [(String, String?, String, [String])] = [
            ("32/38", nil, "flag on, Bra (the tab she starts on)", ["homeSizeTabs"] + jobs),
            ("32/38", "swim", "flag on, Swim, no hips: Top and the ask", ["homeSwimTop", "homeAddHips"] + jobs),
            ("32/38", "underwear", "flag on, Underwear, no hips: the ask", ["homeAddHips"] + jobs),
            ("32/38/29/40.5", "swim", "flag on, Swim, Top and Bottom", ["homeSwimTop", "homeSwimBottom"] + jobs),
        ]
        for (body, tab, what, above) in flagOnLooks {
            // Her last tab, as Home keeps it with her stores (ShopPlaces).
            let places = tab.map { Self.places.replacingOccurrences(of: "\"shopped\":true", with: "\"shopped\":true,\"homeSizeTab\":\"\($0)\"") } ?? Self.places
            // Phase 520 (F10.1): the shipped Home, as a build reads its own flag (no argument): the gate's rule is the shipped app's.
            let home = launch(["-myBody", body, "-shopOffline", "-shopPlaces", places, "-appearance", "light"], tab: "home")
            // The card's tabs, on every tab of it (her size, "homeYourSize", is the Bra tab's only; the pre-run audit).
            XCTAssertTrue(element(home, "homeSizeTabs").waitForExistence(timeout: 60), "Home's tab card (\(what))")
            let width = home.windows.firstMatch.frame.width
            if width > 375 {
                if smallest { XCTFail("the workflow's smallest iPhone is \(width) points wide, not 375 or less, so nothing was checked"); return }
                home.terminate()
                throw XCTSkip("Phase 464's rule is for the smallest iPhone (375 points or less); this screen is \(width) points wide")
            }
            let bar = home.tabBars.firstMatch
            XCTAssertTrue(bar.exists && bar.frame.minY > 0, "the tab bar (\(what))")
            keep(home, "smallest-home-swim-underwear-\(tab ?? "bra")-\(body == "32/38" ? "no-hips" : "hips")-\(Int(width.rounded()))pt-light")
            for id in above {
                let tile = element(home, id)
                XCTAssertTrue(tile.waitForExistence(timeout: 30), "\(id) (\(what))")
                XCTAssertLessThanOrEqual(tile.frame.maxY, bar.frame.minY, "\(id) above the tab bar, unscrolled (\(what))")
            }
            XCTAssertEqual(home.descendants(matching: .any).matching(identifier: "homeAddWaistHips").count, 0, "no SU-2 row on Home with the flag on (\(what))")
            XCTAssertEqual(home.descendants(matching: .any).matching(identifier: "homeFitGuide").count, 0, "one Fit guides row, not the two tiles (\(what))")
            home.terminate()
        }
    }

    // MARK: 10. The screens for Dan and the pictures phase

    /// Home (top and scrolled), both guides from Home, Update measurements, the Shop tab (top, its chip row scrolled,
    /// a saved listing's size bar, card and the card's row), My sizes, and a brand's page (a letter brand,
    /// Victoria's Secret, and a band-and-cup brand, Glamorise), light and dark, at the default
    /// text and the largest. Named for the screen and the device's width in points.
    func testScreensForDan() {
        // Phase 470 (run 106 stopped here on two of three simulators): these are pictures, not a gate, so a
        // failure costs its own picture and the rest are still kept. The workflow keeps each failure's message.
        continueAfterFailure = true
        for appearance in ["light", "dark"] {
            for (size, extra) in [("default", [String]()), ("largest", Self.largest)] {
                let common = ["-appearance", appearance] + extra
                var width = 0

                // Home, at rest and scrolled (the bar behind the status bar), and Update measurements.
                let home = launch(["-myBody", Self.body, "-shopOffline", "-shopPlaces", Self.places] + common, tab: "home")
                XCTAssertTrue(home.staticTexts["homeYourSize"].waitForExistence(timeout: 60), "Home (\(appearance), \(size))")
                width = Int(home.windows.firstMatch.frame.width.rounded())
                let tag = "\(width)pt-\(appearance)-\(size)"
                keep(home, "screen-home-\(tag)")
                // Phase 470 (Dan, 2026-11-05): on the smallest iPhone, the guides in view without scrolling, by the
                // layout's figures; only this step runs there, so a miss shows in for-dan/screens-failures.txt. Phase 520
                // (the 1.1.0 audit, F10.1): as 1.1.0 ships, the one Fit guides row and its sheet (Phase 513, RULEBOOK 512.11).
                let guidesRow = element(home, "homeFitGuides")
                if width <= 375 && size == "default" {
                    XCTAssertTrue(guidesRow.waitForExistence(timeout: 10), "the Fit guides row (\(appearance))")
                    XCTAssertLessThanOrEqual(guidesRow.frame.maxY, home.tabBars.firstMatch.frame.minY, "the Fit guides row above the tab bar, unscrolled (\(appearance))")
                }
                for (rowID, guideID, name) in [("fitGuidesRowFit", "fitGuide", "fit-guide"), ("fitGuidesRowShape", "shapeGuide", "shape-guide")] {
                    guard bringIntoView(home, guidesRow) else { XCTFail("the Fit guides row (\(appearance), \(size))"); break }
                    guidesRow.tap()
                    let row = element(home, rowID)
                    guard row.waitForExistence(timeout: 10) else { XCTFail("the Fit guides sheet (\(appearance), \(size))"); break }
                    if name == "fit-guide" { keep(home, "screen-home-fit-guides-sheet-\(tag)") }
                    // Phase 520 (full run 2): at the largest text the sheet opens at half height, its rows below;
                    // bringIntoView's swipe down closes a sheet (the smallest iPhone, run 2), and a drag that starts on a
                    // row opens that row's guide (focused run 45546054892). So the sheet is only dragged up, slowly and
                    // held so it doesn't coast, from its heading ("Fit guides", left of Done: text, never a row), by what
                    // the row still has to rise, until the row is on screen: first from the heading, which takes the
                    // sheet to full height, then from the bottom of its line of text (just above the first row); the
                    // tap itself scrolls a row the rest of the way into view.
                    let done = element(home, "fitGuidesDone")
                    let intro = home.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "What a good fit")).firstMatch
                    var lifts = 0
                    while !(row.exists && row.isHittable && home.windows.firstMatch.frame.contains(row.frame)) && lifts < 4 {
                        let window = home.windows.firstMatch
                        let origin = window.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
                        let endY = window.frame.minY + 60
                        var x = window.frame.midX
                        var startY: CGFloat = 0
                        if lifts == 0, done.exists, done.frame.midY > endY + 40 {
                            x = max(window.frame.minX + 30, done.frame.minX - 100)
                            startY = done.frame.midY
                        } else if intro.exists {
                            startY = min(intro.frame.maxY - 10, window.frame.maxY - 60)
                        }
                        guard startY > endY + 40 else { break }
                        origin.withOffset(CGVector(dx: x, dy: startY))
                            .press(forDuration: 0.05, thenDragTo: origin.withOffset(CGVector(dx: x, dy: endY)),
                                   withVelocity: .slow, thenHoldForDuration: 0.3)
                        lifts += 1
                    }
                    row.tap()
                    // Phase 523 (run 46114177126, the big iPhone, the largest text): with swim's and underwear's guides
                    // above it, the shape guide's row is the sheet's fourth, and the tap that scrolled it into view landed
                    // while the sheet still moved, so nothing opened, and the back button the next line taps didn't exist,
                    // which ended the test before the dark screens. A tap that opened nothing is made once more on the
                    // settled row; a guide that still doesn't open fails here and the sheet is closed, so the rest of the
                    // screens are still kept.
                    let guide = element(home, guideID)
                    if !guide.waitForExistence(timeout: 5) && row.exists && row.isHittable { row.tap() }
                    if guide.waitForExistence(timeout: 15) {
                        keep(home, "screen-home-\(name)-\(tag)")
                        home.navigationBars.buttons.firstMatch.tap()
                    } else {
                        XCTFail("the \(name) opened from the Fit guides sheet (\(appearance), \(size))")
                        // Done sits at the sheet's top, scrolled away when the sheet is at its end (the pre-run review's
                        // finding 2): swipes down scroll the sheet to its top, then close it.
                        var closes = 0
                        while element(home, "fitGuidesSheet").exists && closes < 8 { home.swipeDown(); closes += 1 }
                    }
                    _ = guidesRow.waitForExistence(timeout: 15)
                }
                XCTAssertTrue(home.staticTexts["homeYourSize"].waitForExistence(timeout: 10) || home.buttons["homeStartShopping"].waitForExistence(timeout: 5), "back on Home (\(appearance), \(size))")
                home.swipeDown()
                home.swipeUp()
                keep(home, "screen-home-scrolled-\(tag)")
                let update = home.buttons["homeUpdate"]
                XCTAssertTrue(bringIntoView(home, update), "Update measurements (\(appearance), \(size))")
                update.tap()
                XCTAssertTrue(home.textFields["mySizesUnderbust"].waitForExistence(timeout: 15), "the form (\(appearance), \(size))")
                keep(home, "screen-update-measurements-\(tag)")
                home.terminate()

                // The Shop tab: its top, scrolled, and (Phase 502) the search opened with nothing typed.
                let shop = launch(["-shopOffline", "-shopPlaces", Self.places] + common, tab: "shop")
                XCTAssertTrue(element(shop, "shopHome").waitForExistence(timeout: 30), "the Shop tab (\(appearance), \(size))")
                keep(shop, "screen-shop-\(tag)")
                shop.swipeUp()
                keep(shop, "screen-shop-scrolled-\(tag)")
                shop.swipeDown()
                let search = shop.buttons["shopFindYourStore"]
                if search.waitForExistence(timeout: 10) {
                    search.tap()
                    if element(shop, "shopSearchCategories").waitForExistence(timeout: 10) {
                        keep(shop, "screen-shop-search-\(tag)")
                    } else {
                        keep(shop, "screen-shop-search-no-categories-\(tag)")
                        XCTFail("the search opened with nothing typed shows the tiles (\(appearance), \(size))")
                    }
                } else {
                    XCTFail("Find your store (\(appearance), \(size))")
                }
                shop.terminate()

                // Phase 502: About, its "Where it works" line, the only place the counts appear.
                let about = launch(common, tab: "about")
                // Focused run 43765353193: at the largest text on an iPhone the line is below the screen, and About is a
                // List, which leaves rows below the screen out of the tree; so, as a person would, scroll to it. Until it is
                // in the tree, as at the default text (not bringIntoView: at the largest text on the smallest iPhone the line
                // may be taller than the list's visible part, so it would never lie inside the window whole).
                let aboutLine = element(about, "aboutWhereItWorks")
                var aboutFound = aboutLine.waitForExistence(timeout: 15)
                var aboutSwipes = 0
                while !aboutFound && aboutSwipes < 10 {
                    about.swipeUp()
                    aboutSwipes += 1
                    aboutFound = aboutLine.waitForExistence(timeout: 2)
                }
                // In the tree can still be just below the screen: once more, so the picture shows it.
                if aboutFound && aboutSwipes > 0 && !aboutLine.isHittable { about.swipeUp() }
                if aboutFound {
                    keep(about, "screen-about-\(tag)")
                } else {
                    XCTFail("About's Where it works line (\(appearance), \(size))")
                }
                about.terminate()

                // A store's size bar and card, on a saved listing.
                let store = launch(["-shopFixture", Self.fixture, "-shopBody", Self.body] + common, tab: "shop")
                let bar = element(store, "shopSizeBar")
                let opened = Date()
                // Phase 502 (Dan, ANSWERS_502_RUN4.md): 60 s for the bar to first appear, the test's wait for Home: a
                // launch's time on a loaded Mac (focused run 43765353193: on the smallest iPhone it came after 30 s, then
                // answered), not one of the bar's own limits.
                XCTAssertTrue(bar.waitForExistence(timeout: 60), "the size bar (\(appearance), \(size))")
                // Phase 470: 120 s, not 60. Three simulators share the runner in this step, and at 60 s the wait ran
                // out on two of them in run 106 while the third was starting.
                // Phase 502 (Dan, ANSWERS_502_FOCUSED1.md and ANSWERS_502_RUN4.md): the bar's own limits, as a person would
                // wait: while it finds her size (waiting for the page, then reading) and, having said "couldn't be read",
                // while the card is still watched for a late answer that replaces that line (ShopReadClock's 90, 30 and
                // 120 seconds, and a margin); ended early by an answer or "slow to load"; then checked. A bar that never
                // answers within its own limits still fails here.
                let settled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@ OR label BEGINSWITH %@", "Match", "This page is slow"), object: bar)
                _ = XCTWaiter().wait(for: [settled], timeout: ShopReadClock.slowPageSeconds + ShopReadClock.readSeconds + ShopReadClock.lateSeconds + 15)
                let answered = bar.exists && bar.label.contains("Match")
                let reads = element(store, "shopBarReadsProbe")
                if answered && reads.exists && reads.label != "reads:1" {
                    // The bar read more than once: a late answer (the failure line, then the card's answer), or the card
                    // starting over. In the result bundle, and as a picture named for it among the screens (a run on three
                    // simulators keeps no test output in screens.log; the pictures' names are in the artifact's manifest).
                    let seconds = Int(Date().timeIntervalSince(opened))
                    let note = "LATE OR REPEATED ANSWER: the bar answered after \(reads.label), \(seconds) s after the store opened (\(device), \(appearance), \(size))"
                    XCTContext.runActivity(named: note) { _ in }
                    keep(store, "screen-shop-bar-late-or-repeated-\(reads.label.replacingOccurrences(of: ":", with: "-"))-\(seconds)s-\(tag)")
                }
                if !answered {
                    // Phase 502 (focused run 43765353193's Failure 2): what the hidden card and the page were doing, from the
                    // app's Debug probes, so a repeat says its own cause.
                    let card = element(store, "shopCardProbe")
                    let load = element(store, "shopLoadProbe")
                    let then = "card \(card.exists ? String(card.label.prefix(40)) : "no probe"); page \(load.exists ? load.label : "no probe"); bar \(reads.exists ? reads.label : "no probe")"
                    XCTFail("the bar shows her size (\(appearance), \(size)): \(bar.exists ? bar.label : "no bar"), \(Int(Date().timeIntervalSince(opened))) s after the store opened; then \(then)")
                }
                if answered {
                    keep(store, "screen-shop-bar-\(tag)")
                    // Phase 537 (the public copy's slower Macs): the bar tapped once more if the card hasn't opened in 15 s (measuredOpenCard).
                    XCTAssertTrue(bar.measuredOpenCard(store.buttons["shopCardDone"]), "the card (\(appearance), \(size))")
                    keep(store, "screen-shop-card-\(tag)")
                    // Phase 470: the card's own row, outside "Why".
                    let cardRow = store.webViews.buttons["How should a bra fit?"]
                    if cardRow.waitForExistence(timeout: 10), bringIntoView(store, cardRow) {
                        keep(store, "screen-shop-card-row-\(tag)")
                    } else {
                        XCTFail("the card's row (\(appearance), \(size))")
                    }
                } else {
                    keep(store, "screen-shop-bar-no-answer-\(tag)")
                }
                store.terminate()

                // Phase 470 (Dan's addendum): with a shape chosen. One look per device, to stay inside the step's time.
                if appearance == "light" && size == "default" {
                    // Phase 520 (F10.1): Your shape on Home's tile is the flag-off Home's (a bra-only hotfix); it says so.
                    let shaped = launch(["-myBody", Self.body, "-shapeSeed", "close", "-shopOffline", "-shopPlaces", Self.places] + common + Self.flagOff, tab: "home")
                    let tile = shaped.buttons["homeShapeGuide"]
                    if tile.waitForExistence(timeout: 60) {
                        keep(shaped, "screen-home-your-shape-\(tag)")
                        if width <= 375 {
                            XCTAssertLessThanOrEqual(max(shaped.buttons["homeFitGuide"].frame.maxY, tile.frame.maxY), shaped.tabBars.firstMatch.frame.minY, "Your shape (Close-set) and How should it fit? above the tab bar, unscrolled")
                        }
                        if bringIntoView(shaped, tile) {
                            tile.tap()
                            if element(shaped, "shapeCard").waitForExistence(timeout: 10) { keep(shaped, "screen-shape-card-chosen-\(tag)") }
                            shaped.navigationBars.buttons.firstMatch.tap()
                            if element(shaped, "shapeGuide").waitForExistence(timeout: 10) { keep(shaped, "screen-shape-guide-chosen-\(tag)") }
                        }
                    } else {
                        XCTFail("Your shape on Home (\(appearance), \(size))")
                    }
                    shaped.terminate()
                    // Dan, ANSWERS_470_WORDS: both tiles in view on the smallest iPhone, always. The longest name
                    // runs to two lines, so it is the one to check.
                    if width <= 375 {
                        let longest = launch(["-myBody", Self.body, "-shapeSeed", "side", "-shopOffline", "-shopPlaces", Self.places] + common + Self.flagOff, tab: "home")
                        let longTile = longest.buttons["homeShapeGuide"]
                        if longTile.waitForExistence(timeout: 60) {
                            keep(longest, "screen-home-your-shape-longest-\(tag)")
                            XCTAssertLessThanOrEqual(max(longest.buttons["homeFitGuide"].frame.maxY, longTile.frame.maxY), longest.tabBars.firstMatch.frame.minY, "Your shape (Side-set, or east-west) and How should it fit? above the tab bar, unscrolled")
                        } else {
                            XCTFail("Your shape (Side-set, or east-west) on Home")
                        }
                        longest.terminate()
                    }
                    // Run 4's Part 2: the same saved page as the bar above; if that bar never answered within its limits,
                    // this one is not tried again (another 315 s of the step's 35 minutes), and says so.
                    if answered {
                        let shapedStore = launch(["-shopFixture", Self.fixture, "-shopBody", Self.body, "-shapeSeed", "close"] + common, tab: "shop")
                        let shapedBar = element(shapedStore, "shopSizeBar")
                        // Phase 502: as the bar above, a launch's 60 s to appear, then the bar's own limits (a late answer too).
                        let shapedSettled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@ OR label BEGINSWITH %@", "Match", "This page is slow"), object: shapedBar)
                        if shapedBar.waitForExistence(timeout: 60), XCTWaiter().wait(for: [shapedSettled], timeout: ShopReadClock.slowPageSeconds + ShopReadClock.readSeconds + ShopReadClock.lateSeconds + 15) == .completed, shapedBar.label.contains("Match") {
                            shapedBar.tap()
                            let why = shapedStore.webViews.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Why ")).firstMatch
                            if why.waitForExistence(timeout: 15) {
                                why.tap()
                                keep(shapedStore, "screen-why-your-shape-\(tag)")
                            }
                        } else {
                            XCTFail("the reminder inside Why (\(appearance), \(size))")
                        }
                        shapedStore.terminate()
                    } else {
                        XCTFail("the reminder inside Why (\(appearance), \(size)): not tried, the bar above never answered")
                    }
                }

                // My sizes, then a letter brand and a band-and-cup brand.
                let list = launch(["-myBody", Self.body] + common, tab: "mysizes")
                XCTAssertTrue(list.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60), "My sizes (\(appearance), \(size))")
                keep(list, "screen-mysizes-\(tag)")
                list.swipeUp()
                keep(list, "screen-mysizes-scrolled-\(tag)")
                list.terminate()
                for (search, id, name) in [("victoria", "victorias_secret", "letter"), ("glamorise", "glamorise", "band-cup")] {
                    let page = launch(["-myBody", Self.body] + common, tab: "mysizes")
                    openBrand(page, search: search, id: id)
                    keep(page, "screen-brand-\(name)-\(tag)")
                    page.swipeUp()
                    keep(page, "screen-brand-\(name)-scrolled-\(tag)")
                    page.terminate()
                }

                // Phase 541 (Dan's picks, ANSWERS_541_PICKS.md, 2026-12-05): the scanner's new screens for the App Store's
                // pictures, with no "Beta" on any of them: a tag that isn't her size and one that is (mockup 1A), "Read as ·
                // Change" (mockup 2), a brand we don't carry (mockup 4), and Scanned today on Home and in Saved (mockup 3).
                // At the default text, light and dark, on the big iPhone and the iPad (the App Store's sizes): the copy's
                // iPhone screens step used 71.1 of its 90 minutes in run 47217253673, too little room for every size; so on
                // the iPhone in light only (the pre-run review's finding 1), on the iPad (70 minutes spare) light and dark.
                if size == "default" && width > 375 && (appearance == "light" || device == "ipad") {
                    scannerScreens(common: common, tag: tag, appearance: appearance, size: size)
                }
            }
        }
    }

    /// Phase 541: no "Beta" anywhere on a screen (Dan, 2026-12-05).
    private func noBeta(_ app: XCUIApplication, _ what: String) {
        let beta = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Beta'")).count
        XCTAssertEqual(beta, 0, "no Beta on \(what)")
    }

    /// Phase 541: the scanner's screens for Dan's pictures, each from Home's "Scan a tag in a store" with the stand-in's tag.
    private func scannerScreens(common: [String], tag: String, appearance: String, size: String) {
        for (standIn, body, name) in [("another", Self.body, "not-your-size"), ("best-match", Self.body, "your-size"),
                                      ("underwear-not-hers", "32/38/29/40.5", "read-as")] {
            let app = launch(["-myBody", body, "-shopOffline", "-shopPlaces", Self.places, "-scanStandIn", standIn] + common, tab: "home")
            let button = element(app, "homeScanTag")
            guard button.waitForExistence(timeout: 60), bringIntoView(app, button) else {
                XCTFail("Home's Scan a tag in a store (\(name), \(appearance), \(size))")
                app.terminate()
                continue
            }
            button.tap()
            if element(app, "scanAnswer").waitForExistence(timeout: 30) {
                keep(app, "screen-scan-\(name)-\(tag)")
                noBeta(app, "the scanner's \(name) answer (\(appearance), \(size))")
                if standIn == "best-match" {
                    // Done, then Home with "Scanned today (1)" on the scan card, then Saved with its group.
                    app.buttons["scanDone"].tap()
                    let row = element(app, "homeScannedToday")
                    if row.waitForExistence(timeout: 15), bringIntoView(app, row) {
                        keep(app, "screen-home-scanned-today-\(tag)")
                        noBeta(app, "Home with Scanned today (\(appearance), \(size))")
                        row.tap()
                        if element(app, "savedScannedRow-0").waitForExistence(timeout: 15) {
                            keep(app, "screen-saved-scanned-today-\(tag)")
                            noBeta(app, "Saved with Scanned today (\(appearance), \(size))")
                        } else {
                            XCTFail("Saved's Scanned today group (\(appearance), \(size))")
                        }
                    } else {
                        XCTFail("Home's Scanned today row (\(appearance), \(size))")
                    }
                }
            } else {
                XCTFail("the scanner's \(name) answer (\(appearance), \(size))")
            }
            app.terminate()
        }
        // A brand we don't carry, from "My brand isn't here" (no size typed).
        let app = launch(["-myBody", Self.body, "-shopOffline", "-shopPlaces", Self.places, "-scanStandIn", "nothing"] + common, tab: "home")
        let button = element(app, "homeScanTag")
        guard button.waitForExistence(timeout: 60), bringIntoView(app, button) else {
            XCTFail("Home's Scan a tag in a store (a brand we don't carry, \(appearance), \(size))")
            app.terminate()
            return
        }
        button.tap()
        let typeIt = app.descendants(matching: .any)["scanTypeIt"].firstMatch
        if typeIt.waitForExistence(timeout: 20) {
            typeIt.tap()
            let brand = element(app, "scanBrandField")
            if brand.waitForExistence(timeout: 10) {
                brand.tap()
                brand.typeText("No Boundaries")
                let notHere = element(app, "scanBrandNotHere")
                if notHere.waitForExistence(timeout: 10) {
                    _ = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: notHere)], timeout: 10)
                    notHere.tap()
                    if element(app, "scanAddBrand").firstMatch.waitForExistence(timeout: 20) {
                        keep(app, "screen-scan-brand-we-dont-carry-\(tag)")
                        noBeta(app, "a brand we don't carry (\(appearance), \(size))")
                    } else {
                        XCTFail("a brand we don't carry (\(appearance), \(size))")
                    }
                } else {
                    XCTFail("My brand isn't here (\(appearance), \(size))")
                }
            }
        } else {
            XCTFail("Type the brand and size (\(appearance), \(size))")
        }
        app.terminate()
    }
}
