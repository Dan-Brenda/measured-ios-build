// Phase 410: the My sizes tab, driven in the simulator on iPhone and on iPad
// (.github/workflows/ios.yml). Every launch keeps its measurements in memory
// only (-myBody or -myNoData, MySizesProbe.swift), so no test meets another's.
//
// What the rows and the brand page say is checked against
// MySizesFixtureExpected.json: ios/mySizes.test.js writes it from the same
// three scripts the app runs, for the body these tests save, and checks those
// scripts against the fit API for every brand. Each test keeps screenshots,
// named for the device, for the findings and the listing.

import XCTest

final class MySizesUITests: XCTestCase {
    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", "mysizes"] + extra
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

    private func expected() throws -> [String: Any] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "MySizesFixtureExpected", withExtension: "json"))
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    /// Phase 415: taps a box and waits until it has the keyboard, then types (run
    /// 38114828195 typed into the other box when a tap had not moved the cursor yet).
    /// Run 38117668736: the bust box never took the cursor after the underbust box had
    /// it; the app now keeps both boxes above the keyboard. This never types into a
    /// box that hasn't got the cursor: it fails, naming the box, with the screen kept.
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
        keep(app, "mysizes-\(step)")
        guard focused else {
            XCTFail("\(field.identifier) did not take the cursor after three taps (\(step)); the screen is kept as mysizes-\(step)")
            return
        }
        field.typeText(text)
    }

    private func text(_ object: [String: Any], _ key: String) -> String {
        object[key] as? String ?? ""
    }

    /// Her size, the line about brands in general, Edit measurements, and the first brands in the roster's order. Phase
    /// 523, Stage 2: the flag off, the list as before, and no element of the grouped list (the flag-off pass).
    func testListShowsHerSizeAtEachBrand() throws {
        let want = try expected()
        let app = launch(["-myBody", "32/38"] + Self.flagOff)
        let your = app.staticTexts["mySizesYourSize"]
        XCTAssertTrue(your.waitForExistence(timeout: 60), "her sizes were worked out on the phone")
        XCTAssertEqual(your.label, "Your size, \(text(want, "your"))")
        XCTAssertEqual(app.descendants(matching: .any)["mySizesMeasured"].label, text(want, "measured"))
        // Phase 518 (E24a, "1.1.0 audit fixes: words"): the line about brands in general is removed (the engine gives null).
        XCTAssertFalse(app.descendants(matching: .any)["mySizesGeneral"].exists, "no line about brands in general")
        XCTAssertTrue(app.buttons["mySizesEdit"].exists, "Edit measurements at the top")
        XCTAssertEqual(app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesGroup-' OR identifier BEGINSWITH 'mySizesChip-' OR identifier BEGINSWITH 'mySizesRefused-'")).count, 0,
                       "the flag off: no card, chip or refusals line (Phase 523, Stage 2)")
        keep(app, "mysizes-list")
        for brand in try XCTUnwrap(want["first"] as? [[String: Any]]) {
            let row = element(app, "mySizesRow-\(text(brand, "id"))")
            // The list makes its rows as they scroll into view.
            var tries = 0
            while !row.waitForExistence(timeout: 5) && tries < 6 { app.swipeUp(); tries += 1 }
            XCTAssertTrue(row.exists, "\(text(brand, "name")) is listed")
            XCTAssertEqual(row.label, text(brand, "accessibility"))
        }
    }

    /// The search box finds one brand; its row and its page say what the engine says.
    func testSearchAndABrandsPage() throws {
        let want = try expected()
        let brand = try XCTUnwrap(want["brand"] as? [String: Any])
        let first = try XCTUnwrap((want["first"] as? [[String: Any]])?.first)
        let app = launch(["-myBody", "32/38"] + Self.flagOn)
        XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "a search box")
        field.tap()
        field.typeText(text(want, "search"))
        let row = element(app, "mySizesRow-\(text(brand, "id"))")
        XCTAssertTrue(row.waitForExistence(timeout: 10), "the brand searched for")
        XCTAssertEqual(row.label, text(brand, "accessibility"), "her size in the brand's label, her own beside it, the badge and the reason")
        XCTAssertFalse(element(app, "mySizesRow-\(text(first, "id"))").exists, "the other brands are filtered out")
        XCTAssertFalse(app.staticTexts["mySizesYourSize"].exists, "while she searches, the brands come first")
        // Phase 523, Stage 2 (D; the flag on, as 1.1.0 ships): search still finds a single brand, its own row, with no card.
        XCTAssertEqual(app.descendants(matching: .any).matching(NSPredicate(format: "identifier BEGINSWITH 'mySizesGroup-'")).count, 0, "no card while she searches")
        XCTAssertEqual(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Brands without your size")).count, 0, "and no refusals line")
        keep(app, "mysizes-search")
        row.tap()
        let title = app.descendants(matching: .any)["mySizesWhyTitle"]
        XCTAssertTrue(title.waitForExistence(timeout: 30), "the brand's page opened")
        XCTAssertEqual(title.label, text(brand, "whyTitle"))
        XCTAssertEqual(app.descendants(matching: .any)["mySizesWhy"].label, text(brand, "why"))
        for sister in brand["sisters"] as? [String] ?? [] {
            XCTAssertTrue(element(app, "mySizesSister-\(sister)").exists, "the sister size \(sister)")
        }
        keep(app, "mysizes-brand")
    }

    /// Phase 459 (Dan's brief, items 1, 2 and 4): the brands that don't make her size are
    /// folded under "Not made in your size (N)", each with one short line, and search still
    /// finds them; a brand's letter sizes are said once, never as her band and cup size; the
    /// fit check tip once, at the page's end; the line about brands in general only on top.
    /// Phase 523, Stage 2: the fold is the flag-off list's; with the flag on, the refusals line (testGroupedBySize).
    func testNotMadeBrandsFoldAwayAndEachThingIsSaidOnce() throws {
        let want = try expected()
        let notMade = try XCTUnwrap(want["notMade"] as? [String: Any])
        let letters = try XCTUnwrap(want["letters"] as? [String: Any])
        let tip = try XCTUnwrap(want["tip"] as? [String: Any])
        let app = launch(["-myBody", "32/38"] + Self.flagOff)
        XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        // Phase 461 (build 97's run): the group's own identifier sits on an element a List never makes hittable, so the
        // fold is found by its words, the row "Not made in your size (N)" she taps, whatever element carries them.
        let title = text(notMade, "title")
        let folded = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Not made in your size")).firstMatch
        var tries = 0
        // Phase 513 (run 44932291691, the big iPhone): 30 swipes ran out before the fold; each swipe that lands while the
        // last one's scroll is still moving stops it, so a quick runner covers less of the list. The same fold, more room.
        while !(folded.exists && folded.isHittable) && tries < 60 { app.swipeUp(); tries += 1 }
        XCTAssertTrue(folded.exists, "the folded brands, after the ones that make her size")
        XCTAssertTrue(folded.label.contains(title) || app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch.exists,
                      "titled with how many: \(title), read \(folded.label)")
        XCTAssertFalse(element(app, "mySizesRow-\(text(notMade, "id"))").exists, "folded until she opens it")
        keep(app, "mysizes-not-made-folded")
        folded.tap()
        let row = element(app, "mySizesRow-\(text(notMade, "id"))")
        tries = 0
        while !row.exists && tries < 20 { app.swipeUp(); tries += 1 }
        XCTAssertTrue(row.exists, "\(text(notMade, "name")) is in it")
        XCTAssertEqual(row.label, text(notMade, "accessibility"), "one short line")
        keep(app, "mysizes-not-made-open")
        app.terminate()

        // Search finds a folded brand too.
        let searched = launch(["-myBody", "32/38"] + Self.flagOff)
        XCTAssertTrue(searched.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        let field = searched.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.tap()
        field.typeText(text(notMade, "search"))
        XCTAssertTrue(element(searched, "mySizesRow-\(text(notMade, "id"))").waitForExistence(timeout: 10), "search finds every brand")
        searched.terminate()

        // A brand's letter sizes: once, under "Letter sizes".
        let lettered = launch(["-myBody", "32/38"])
        XCTAssertTrue(lettered.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        let letterSearch = lettered.searchFields.firstMatch
        XCTAssertTrue(letterSearch.waitForExistence(timeout: 10))
        letterSearch.tap()
        letterSearch.typeText(text(letters, "search"))
        let brandRow = element(lettered, "mySizesRow-\(text(letters, "id"))")
        XCTAssertTrue(brandRow.waitForExistence(timeout: 10))
        brandRow.tap()
        XCTAssertTrue(lettered.descendants(matching: .any)["mySizesWhyTitle"].waitForExistence(timeout: 30))
        let lettersWhy = element(lettered, "mySizesLettersWhy")
        tries = 0
        while !lettersWhy.exists && tries < 10 { lettered.swipeUp(); tries += 1 }
        XCTAssertEqual(lettersWhy.label, text(letters, "why"))
        XCTAssertEqual(lettered.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Letter sizes")).count, 1, "\"Letter sizes\" once")
        XCTAssertFalse(lettered.descendants(matching: .any)["mySizesGeneral"].exists, "the line about brands in general is on My sizes' top card only")
        keep(lettered, "mysizes-letters-once")
        lettered.terminate()

        // The fit check tip once, at the page's end.
        let tipped = launch(["-myBody", "32/38"])
        XCTAssertTrue(tipped.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
        let search = tipped.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 10))
        search.tap()
        search.typeText(text(tip, "search"))
        let tipRow = element(tipped, "mySizesRow-\(text(tip, "id"))")
        XCTAssertTrue(tipRow.waitForExistence(timeout: 10))
        tipRow.tap()
        XCTAssertTrue(tipped.descendants(matching: .any)["mySizesWhyTitle"].waitForExistence(timeout: 30))
        let tipText = element(tipped, "mySizesTip")
        tries = 0
        while !tipText.exists && tries < 10 { tipped.swipeUp(); tries += 1 }
        XCTAssertEqual(tipText.label, text(tip, "tip"))
        XCTAssertEqual(tipped.descendants(matching: .any).matching(NSPredicate(format: "label == %@", text(tip, "tip"))).count, 1, "the tip once")
        keep(tipped, "mysizes-tip-once")
    }

    /// Nothing saved: the tab is the measurements screen itself (Phase 412), a
    /// refused value in the extension's words, then saved, edited and deleted.
    func testAddEditAndDeleteMeasurements() throws {
        let want = try expected()
        let edit = try XCTUnwrap(want["edit"] as? [String: Any])
        let refused = try XCTUnwrap(want["refused"] as? [String: Any])
        let app = launch(["-myNoData"])
        let underbust = app.textFields["mySizesUnderbust"]
        let bust = app.textFields["mySizesBust"]
        XCTAssertTrue(underbust.waitForExistence(timeout: 60), "with nothing saved, the tab asks for her measurements")
        XCTAssertTrue(app.descendants(matching: .any).matching(identifier: "measureHowTo").firstMatch.exists, "with How do I measure?")
        keep(app, "mysizes-empty")
        type(text(refused, "underbust"), into: underbust, app, "refused-underbust")
        type(text(refused, "bust"), into: bust, app, "refused-bust")
        app.buttons["mySizesSaveBar"].tap()
        let error = app.descendants(matching: .any)["mySizesError"]
        XCTAssertTrue(error.waitForExistence(timeout: 15), "a value the extension refuses is refused")
        XCTAssertEqual(error.label, text(refused, "message"))
        keep(app, "mysizes-form-refused")
        let delete = String(repeating: XCUIKeyboardKey.delete.rawValue, count: 8)
        type(delete + text(edit, "underbust"), into: underbust, app, "edit-underbust")
        type(delete + text(edit, "bust"), into: bust, app, "edit-bust")
        app.buttons["mySizesSaveBar"].tap()
        let your = app.staticTexts["mySizesYourSize"]
        XCTAssertTrue(your.waitForExistence(timeout: 60), "saved, and her sizes worked out")
        XCTAssertEqual(your.label, "Your size, \(text(edit, "your"))")
        XCTAssertEqual(app.descendants(matching: .any)["mySizesMeasured"].label, text(edit, "measured"))
        keep(app, "mysizes-saved")
        app.buttons["mySizesEdit"].tap()
        XCTAssertTrue(underbust.waitForExistence(timeout: 10))
        let prefilled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", text(edit, "underbust")), object: underbust)
        XCTAssertEqual(XCTWaiter().wait(for: [prefilled], timeout: 15), .completed, "the form opens with what she saved")
        let deleteButton = app.buttons["mySizesDelete"]
        XCTAssertTrue(deleteButton.waitForExistence(timeout: 10))
        // Phase 520 (the pre-run review): the flag-on form is taller (the waist and hips group), so brought into view first.
        var moves = 0
        while !deleteButton.isHittable && moves < 8 { app.swipeUp(); moves += 1 }
        deleteButton.tap()
        deleteButton.tap()
        XCTAssertTrue(app.descendants(matching: .any)["Your size at every brand"].waitForExistence(timeout: 15), "deleted: nothing saved again, the tab asks again")
        XCTAssertFalse(app.staticTexts["mySizesYourSize"].exists)
    }

    /// The tab and a brand's page in light and dark, at normal and the largest text.
    func testScreenshotsInEachAppearanceAndTextSize() throws {
        let want = try expected()
        let brand = try XCTUnwrap(want["brand"] as? [String: Any])
        let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        for appearance in ["light", "dark"] {
            for (size, extra) in [("normal", [String]()), ("largest", largest)] {
                let app = launch(["-myBody", "32/38", "-appearance", appearance] + extra)
                XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60))
                keep(app, "mysizes-\(appearance)-\(size)-text")
                let field = app.searchFields.firstMatch
                XCTAssertTrue(field.waitForExistence(timeout: 10))
                field.tap()
                field.typeText(text(want, "search"))
                let row = element(app, "mySizesRow-\(text(brand, "id"))")
                XCTAssertTrue(row.waitForExistence(timeout: 10))
                var tries = 0
                while !row.isHittable && tries < 6 { app.swipeUp(); tries += 1 }
                row.tap()
                XCTAssertTrue(app.descendants(matching: .any)["mySizesWhyTitle"].waitForExistence(timeout: 30))
                keep(app, "mysizes-brand-\(appearance)-\(size)-text")
                app.terminate()
            }
        }
    }

    // MARK: Phase 523, Stage 2 (UX-7, D; Dan's pick of 2026-11-27, RULEBOOK 523.10): grouped by size

    /// The flag on, as 1.1.0 ships (Debug's launch argument); the flag-off passes above show the list as before.
    private static let flagOn = ["-swimUnderwear", "on"]
    private static let flagOff = ["-swimUnderwear", "off"]
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    /// Scrolls the list until the element is drawn and on the screen (a List makes no row it hasn't shown).
    /// Near targets slowly (a quick swipe can carry one past the screen); the line at the bottom quickly.
    private func scrollTo(_ app: XCUIApplication, _ target: XCUIElement, limit: Int = 60, fast: Bool = false) {
        var tries = 0
        while !(target.exists && target.isHittable) && tries < limit {
            if fast { app.swipeUp() } else { app.swipeUp(velocity: .slow) }
            tries += 1
        }
    }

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

    private func count(_ app: XCUIApplication, _ id: String) -> Int {
        app.descendants(matching: .any).matching(identifier: id).count
    }

    /// Bras, grouped: one card per size, its badges once in order with their chips (a chip opens the brand's page),
    /// "+[n] more" opening the rest, a row under "Other sizes", and every refusal in one line at the bottom that opens to
    /// each brand with its badge and reason. Dark mode (Dan's) at the default and the largest text, on the iPhone and the
    /// iPad (light: testScreenshotsInEachAppearanceAndTextSize's pictures; search: testSearchAndABrandsPage).
    func testGroupedBySize() throws {
        let want = try expected()
        let g = try XCTUnwrap(want["groups"] as? [String: Any])
        let card = try XCTUnwrap(g["card"] as? [String: Any])
        let chip = try XCTUnwrap(g["chip"] as? [String: Any])
        let other = try XCTUnwrap(g["other"] as? [String: Any])
        let refused = try XCTUnwrap(g["refused"] as? [String: Any])
        let sizes = try XCTUnwrap(g["sizes"] as? [String])
        let badges = try XCTUnwrap(card["badges"] as? [String])
        let section = text(g, "section")
        let key = text(card, "key")
        let looks: [(name: String, args: [String], large: Bool)] = [("dark", ["-appearance", "dark"], false), ("dark-largest", ["-appearance", "dark"] + Self.largest, true)]
        for look in looks {
            let app = launch(["-myBody", "32/38"] + Self.flagOn + look.args)
            XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60), "her sizes (\(look.name))")
            XCTAssertFalse(element(app, "mySizesNotMade").exists, "no \"Not made in your size\" fold: the refusals line is at the bottom")
            keep(app, "mysizes-grouped-top-\(look.name)")
            // Her size's card, once: its size and "[n] brands", its first badge and its first brand, a chip.
            let heading = element(app, "mySizesGroup-bras-\(section)-\(key)")
            scrollTo(app, heading)
            XCTAssertTrue(heading.exists, "the card for \(key) (\(look.name))")
            XCTAssertEqual(heading.label, text(card, "label"))
            XCTAssertEqual(count(app, "mySizesGroup-bras-\(section)-\(key)"), 1, "one card for \(key), never two")
            let firstBadge = element(app, "mySizesGroupBadge-bras-\(section)-\(key)-0")
            scrollTo(app, firstBadge, limit: 12)
            XCTAssertEqual(firstBadge.label, badges.first, "the card's first badge")
            let first = element(app, "mySizesChip-bras-\(section)-\(text(chip, "id"))")
            scrollTo(app, first, limit: 12)
            XCTAssertEqual(first.label, text(chip, "label"))
            keep(app, "mysizes-grouped-card-\(look.name)")
            // A chip opens its brand's page.
            clearOfBars(app, first)
            first.tap()
            XCTAssertTrue(app.descendants(matching: .any)["mySizesWhyTitle"].waitForExistence(timeout: 30), "the chip opened its brand's page (\(look.name))")
            app.navigationBars.buttons.firstMatch.tap()
            XCTAssertTrue(first.waitForExistence(timeout: 15), "back on My sizes")
            // "+[n] more" opens the card's other brands. At the largest text it is read, not opened (the pre-run review,
            // finding 4: the opened card, a chip a line, would be minutes of scrolling); the default look opens it.
            let more = (card[look.large ? "moreLargest" : "more"] as? [Any])?.first as? String
            if let more, let hidden = g["hidden"] as? [String: Any] {
                let button = element(app, "mySizesMore-bras-\(section)-\(key)-0")
                scrollTo(app, button, limit: 12)
                XCTAssertEqual(button.label, more)
                let behind = element(app, "mySizesChip-bras-\(section)-\(text(hidden, "id"))")
                XCTAssertFalse(behind.exists, "behind \"\(more)\" until she opens it")
            }
            if !look.large, let more, let hidden = g["hidden"] as? [String: Any] {
                let button = element(app, "mySizesMore-bras-\(section)-\(key)-0")
                let behind = element(app, "mySizesChip-bras-\(section)-\(text(hidden, "id"))")
                clearOfBars(app, button)
                button.tap()
                XCTAssertTrue(behind.waitForExistence(timeout: 10), "\(more) opens the card's every brand")
                XCTAssertFalse(element(app, "mySizesMore-bras-\(section)-\(key)-0").exists, "and goes")
                keep(app, "mysizes-grouped-more-\(look.name)")
            }
            // Its other badges, each once, in order (Strong Match, then Good, then Fair).
            for (index, badge) in badges.enumerated().dropFirst() {
                let pill = element(app, "mySizesGroupBadge-bras-\(section)-\(key)-\(index)")
                scrollTo(app, pill)
                XCTAssertEqual(pill.label, badge, "the card's badges once each, in order")
            }
            XCTAssertFalse(element(app, "mySizesGroupBadge-bras-\(section)-\(key)-\(badges.count)").exists, "no badge twice")
            // The next sizes, each one card.
            for size in sizes.dropFirst() {
                let next = element(app, "mySizesGroup-bras-\(section)-\(size)")
                scrollTo(app, next)
                XCTAssertTrue(next.exists, "a card for \(size)")
                XCTAssertEqual(count(app, "mySizesGroup-bras-\(section)-\(size)"), 1, "one card for \(size), never two")
            }
            // A size one or two brands give: the brand's own row under "Other sizes".
            let row = element(app, "mySizesOther-bras-\(text(other, "section"))-\(text(other, "id"))")
            scrollTo(app, row)
            XCTAssertTrue(row.exists, "a row under Other sizes")
            XCTAssertEqual(row.label, text(other, "label"))
            XCTAssertEqual(element(app, "mySizesOthers-bras-\(text(other, "section"))").label, text(g, "othersTitle"))
            keep(app, "mysizes-grouped-others-\(look.name)")
            // Every refusal in one line at the bottom, closed until she opens it. Found by its words, as Phase 461's fold
            // is: a List may not make its title's own element hittable.
            let title = text(g, "refusedTitle")
            let line = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Brands without your size")).firstMatch
            scrollTo(app, line, limit: 80, fast: true)
            XCTAssertTrue(line.exists, "the refusals line at the bottom (\(look.name))")
            XCTAssertTrue(line.label.contains(title) || app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch.exists,
                          "titled with how many brands: \(title), read \(line.label)")
            let refusal = element(app, "mySizesRefusedRow-bras-\(text(refused, "id"))-0")
            XCTAssertFalse(refusal.exists, "closed until she opens it")
            keep(app, "mysizes-grouped-refusals-\(look.name)")
            clearOfBars(app, line)
            line.tap()
            // A List makes no row it hasn't shown: brought up until it exists (the pre-run review, finding 3).
            var opens = 0
            while !refusal.waitForExistence(timeout: 2) && opens < 6 { app.swipeUp(velocity: .slow); opens += 1 }
            XCTAssertTrue(refusal.exists, "it opens to each brand")
            scrollTo(app, refusal, limit: 12)
            XCTAssertEqual(refusal.label, text(refused, "label"), "with its own badge and reason")
            keep(app, "mysizes-grouped-refusals-open-\(look.name)")
            app.terminate()
        }
    }
}
