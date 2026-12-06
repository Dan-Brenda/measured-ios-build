// Phase 476 (Dan's brief, "Apple's rating prompt in the app, at a good moment", and his answers of 2026-11-09):
// About's "Rate Measured Size on the App Store" row, the request going through a stand-in, and "Delete my saved data"
// clearing the prompt's three values. No Mac here, so these first run in the next release's Mac run. Every launch keeps
// nothing on disk (MySizesProbe.swift) and no test reaches a store: the Shop test loads the saved Amazon page the Shop
// tab's tests use. With -ratingStandIn (Debug only) the app counts the request on screen instead of asking iOS, and
// About's links say where they would go instead of opening; the probe "ratingProbe" reads "requests:N first:set|none
// sized:N asked:<version>|none" (RatingPrompt.swift). Apple's own prompt can only be seen in a released build.

import XCTest

final class RatingPromptUITests: XCTestCase {
    static let fixture = "amazon-B00DS4V7HU"
    static let review = "https://apps.apple.com/app/id6821079398?action=write-review"

    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String], tab: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab, "-ratingStandIn"] + extra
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

    /// True when the element's label never contained the words, looked at every half second for the whole duration.
    private func neverSays(_ element: XCUIElement, _ words: String, for duration: TimeInterval) -> Bool {
        let end = Date().addingTimeInterval(duration)
        repeat {
            if element.exists && element.label.contains(words) { return false }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        } while Date() < end
        return !element.label.contains(words)
    }

    private func reveal(_ app: XCUIApplication, _ target: XCUIElement, up: Bool = true) {
        var tries = 0
        while !(target.exists && target.isHittable) && tries < 12 {
            if up { app.swipeUp() } else { app.swipeDown() }
            tries += 1
        }
    }

    /// A record of the Shop tab's (ShopPlaces.Saved), as -shopPlaces takes it: first opened `days` ago.
    private func places(days: Double, sized: Int, asked: String? = nil) -> String {
        let firstOpen = Int((Date().timeIntervalSince1970 - days * 86_400) * 1000)
        let askedPart = asked.map { #","ratingAskedVersion":"\#($0)""# } ?? ""
        return #"{"welcomed":true,"firstLaunchAt":\#(firstOpen),"sizedCount":\#(sized)\#(askedPart)}"#
    }

    // MARK: About's row

    /// "Rate Measured Size on the App Store", under "Found a wrong size?", opens the App Store's write-review page.
    func testAboutRateRowOpensTheReviewPage() {
        let app = launch([], tab: "about")
        let row = app.buttons["aboutRate"]
        reveal(app, row)
        XCTAssertTrue(row.waitForExistence(timeout: 30), "About's rating row")
        XCTAssertTrue(row.label.contains("Rate Measured Size on the App Store"), row.label)
        // Phase 485 (the first Mac run since Phase 476, 43379786910): on the iPad the row is in view at once, at the
        // list's foot, and Version below it was not drawn yet. Version brought into view too, and under the row.
        let version = app.descendants(matching: .any).matching(identifier: "aboutVersion").firstMatch
        reveal(app, version)
        XCTAssertTrue(version.exists, "Version is under it")
        XCTAssertGreaterThan(version.frame.minY, row.frame.maxY - 1, "Version is under it")
        keep(app, "about-rate-row")
        row.tap()
        let opened = element(app, "aboutOpenedProbe")
        XCTAssertTrue(wait(opened, "label == %@", "opened:\(Self.review)", timeout: 10), "the write-review address: \(opened.label)")
        XCTAssertEqual(app.state, .runningForeground, "the stand-in kept the app in front")
        // Its tap is the only thing that opens it: no prompt was asked for.
        XCTAssertTrue(element(app, "ratingProbe").label.hasPrefix("requests:0 "), element(app, "ratingProbe").label)
        app.terminate()
    }

    // MARK: The request, through the stand-in

    /// A Best Match on the saved listing, her third listing, five days after the first open: two seconds on, the
    /// request reaches the stand-in once and the version is kept. Her second listing, or the same version again: none.
    func testTheRequestGoesThroughTheStandIn() throws {
        // Phase 537 (the public copy's run 47172498613, the iPhone: the bar showed Best Match just after its 60 s, on both tries):
        // each launch's bar is waited for 120 s on a slow Mac.
        let probe: (XCUIApplication) -> XCUIElement = { self.element($0, "ratingProbe") }
        let app = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPlaces", places(days: 5, sized: 2)], tab: "shop")
        let bar = element(app, "shopSizeBar")
        XCTAssertTrue(bar.waitForExistence(timeout: 30), "the size bar")
        XCTAssertTrue(wait(bar, "label CONTAINS %@", "Best Match", timeout: 120), "the bar's Best Match: \(bar.label)")
        XCTAssertTrue(wait(probe(app), "label CONTAINS %@", "sized:3", timeout: 10), "counted, the third: \(probe(app).label)")
        XCTAssertTrue(wait(probe(app), "label BEGINSWITH %@", "requests:1 ", timeout: 15), "the request, two seconds on: \(probe(app).label)")
        let label = probe(app).label
        let asked = try XCTUnwrap(label.components(separatedBy: " asked:").last)
        XCTAssertNotEqual(asked, "none", "the version it asked in is kept: \(label)")
        keep(app, "rating-stand-in")
        // Once: nothing more is asked while she stays on the listing.
        XCTAssertTrue(neverSays(probe(app), "requests:2", for: 6), probe(app).label)
        app.terminate()

        // The second listing that gave a size: counted, no request.
        let second = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPlaces", places(days: 5, sized: 1)], tab: "shop")
        XCTAssertTrue(wait(element(second, "shopSizeBar"), "label CONTAINS %@", "Best Match", timeout: 120), "the bar's Best Match: \(element(second, "shopSizeBar").label)")
        XCTAssertTrue(wait(probe(second), "label CONTAINS %@", "sized:2", timeout: 10), probe(second).label)
        XCTAssertTrue(neverSays(probe(second), "requests:1", for: 6), "no request before the third: \(probe(second).label)")
        second.terminate()

        // Already asked in this version: no request.
        let again = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPlaces", places(days: 5, sized: 2, asked: asked)], tab: "shop")
        XCTAssertTrue(wait(element(again, "shopSizeBar"), "label CONTAINS %@", "Best Match", timeout: 120), "the bar's Best Match: \(element(again, "shopSizeBar").label)")
        XCTAssertTrue(neverSays(probe(again), "requests:1", for: 6), "no second request in \(asked): \(probe(again).label)")
        again.terminate()

        // Two days after the first open: no request.
        let early = launch(["-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPlaces", places(days: 2, sized: 2)], tab: "shop")
        XCTAssertTrue(wait(element(early, "shopSizeBar"), "label CONTAINS %@", "Best Match", timeout: 120), "the bar's Best Match: \(element(early, "shopSizeBar").label)")
        XCTAssertTrue(neverSays(probe(early), "requests:1", for: 6), "no request before three days: \(probe(early).label)")
        early.terminate()
    }

    // MARK: Delete my saved data

    /// "Delete my saved data" clears the first-open date, the count and the version asked in, together.
    func testDeleteMySavedDataClearsTheRatingValues() {
        let app = launch(["-myBody", "32/38", "-shopPlaces", places(days: 10, sized: 3, asked: "0.0.1")], tab: "home")
        let probe = element(app, "ratingProbe")
        XCTAssertTrue(wait(probe, "label ENDSWITH %@", "first:set sized:3 asked:0.0.1", timeout: 30), "the three values, before: \(probe.label)")
        let update = app.buttons["homeUpdate"]
        reveal(app, update, up: false)
        XCTAssertTrue(update.waitForExistence(timeout: 60), "Update measurements")
        update.tap()
        let delete = app.buttons["mySizesDelete"]
        reveal(app, delete)
        XCTAssertTrue(delete.waitForExistence(timeout: 10))
        delete.tap()
        delete.tap()
        XCTAssertTrue(app.descendants(matching: .any)["Add your measurements to see your size"].waitForExistence(timeout: 15), "everything deleted")
        XCTAssertTrue(wait(probe, "label ENDSWITH %@", "first:none sized:0 asked:none", timeout: 10), "all three gone: \(probe.label)")
        keep(app, "rating-values-after-delete")
        app.terminate()
    }
}
