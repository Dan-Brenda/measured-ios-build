// Phase 415: the mock-ups Dan approves before the build is finished (his
// brief: "real screens from the simulator ... iPhone (including a small one)
// and iPad, light and dark"). Every screen the brief lists, photographed on
// whichever simulator runs it: the welcome and its hint, the measuring guide,
// Home, the Shop home with its hint, the search, a store with the browser's
// controls and the Find my size bar before and after a read, the hint over
// the bar, the card, a store's pop-up and the window it opens, Update
// measurements and My sizes.
//
// It runs only when asked: MEASURED_MOCKUPS=1, which ios.yml's "mockups"
// input passes on (TEST_RUNNER_MEASURED_MOCKUPS). It records; its few checks
// only make sure each picture shows what its name says. Nothing loads a live
// store: the store is the saved Amazon page every Shop test uses, every
// network load blocked.

import XCTest

final class MockupProbe: XCTestCase {
    static let fixture = "amazon-B00DS4V7HU"
    static let places = #"{"favourites":["victoriassecret","target","skims"],"recent":["amazon","natori"],"welcomed":true}"#

    override func setUpWithError() throws {
        guard ProcessInfo.processInfo.environment["MEASURED_MOCKUPS"] == "1" else {
            throw XCTSkip("set TEST_RUNNER_MEASURED_MOCKUPS=1 (ios.yml's mockups) to photograph the mock-ups")
        }
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        XCUIDevice.shared.appearance = .light
    }

    /// The simulator's own name, as a file name ("iphone-17-pro-max", "iphone-16e", "ipad-pro-13-inch-m5"),
    /// or the screen's size in points where the simulator doesn't say.
    private var device: String {
        let bounds = UIScreen.main.bounds
        let fallback = "\(UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone")-\(Int(bounds.width))x\(Int(bounds.height))"
        let name = (ProcessInfo.processInfo.environment["SIMULATOR_DEVICE_NAME"] ?? fallback).lowercased()
        let slug = name.map { $0.isLetter || $0.isNumber ? String($0) : "-" }.joined()
        return slug.split(separator: "-").joined(separator: "-")
    }

    private func keep(_ app: XCUIApplication, _ name: String, _ appearance: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "mockup-\(device)-\(name)-\(appearance)"
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    private func launch(_ args: [String], _ appearance: String) -> XCUIApplication {
        XCUIDevice.shared.appearance = appearance == "dark" ? .dark : .light
        let app = XCUIApplication()
        app.launchArguments = args + ["-appearance", appearance]
        app.launch()
        _ = app.wait(for: .runningForeground, timeout: 60)
        return app
    }

    private func settle(_ seconds: Double = 1.2) {
        Thread.sleep(forTimeInterval: seconds)
    }

    private func eachAppearance(_ body: (String) -> Void) {
        for appearance in ["light", "dark"] { body(appearance) }
    }

    // MARK: The welcome, and measuring

    func test1Welcome() {
        eachAppearance { look in
            let app = launch(["-firstRun"], look)
            XCTAssertTrue(element(app, "welcome").waitForExistence(timeout: 30), "the welcome")
            settle()
            keep(app, "01-welcome", look)
            let how = app.buttons["measureHowTo"]
            if how.waitForExistence(timeout: 5) {
                how.tap()
                XCTAssertTrue(element(app, "measureGuide").waitForExistence(timeout: 10), "the measuring guide")
                settle()
                keep(app, "02-measure-guide", look)
            }
            app.terminate()
        }
    }

    // MARK: Home

    func test2Home() {
        eachAppearance { look in
            let app = launch(["-tab", "home", "-myBody", "32/38", "-shopOffline", "-shopPlaces", Self.places], look)
            XCTAssertTrue(element(app, "homeYourSize").waitForExistence(timeout: 30), "Home with her size")
            settle()
            keep(app, "03-home", look)
            app.buttons["homeUpdate"].tap()
            XCTAssertTrue(app.textFields["mySizesUnderbust"].waitForExistence(timeout: 10), "Update measurements")
            settle(1.5)
            keep(app, "04-update-measurements", look)
            app.terminate()
            let empty = launch(["-tab", "home", "-myNoData", "-shopOffline"], look)
            XCTAssertTrue(element(empty, "homeSizeCard").waitForExistence(timeout: 30))
            settle()
            keep(empty, "05-home-no-measurements", look)
            empty.terminate()
        }
    }

    // MARK: The Shop home

    func test3ShopHome() {
        eachAppearance { look in
            let hint = launch(["-firstRun", "-tab", "shop", "-myBody", "32/38", "-shopOffline", "-shopPlaces", Self.places], look)
            XCTAssertTrue(element(hint, "hintShop").waitForExistence(timeout: 30), "the Shop hint")
            settle()
            keep(hint, "06-shop-first-time-hint", look)
            hint.terminate()
            let app = launch(["-tab", "shop", "-myBody", "32/38", "-shopOffline", "-shopPlaces", Self.places], look)
            XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30), "the Shop home")
            settle()
            keep(app, "07-shop-home", look)
            app.swipeUp()
            settle()
            keep(app, "08-shop-home-scrolled", look)
            let bar = app.buttons["shopFindYourStore"]
            let field = app.textFields["shopSearchField"]
            if bar.waitForExistence(timeout: 5) {
                bar.tap()
                _ = field.waitForExistence(timeout: 5)
                field.tap()
                field.typeText("sk")
                settle()
                keep(app, "09-shop-search", look)
            }
            app.terminate()
        }
    }

    // MARK: In a store

    func test4Store() {
        eachAppearance { look in
            let before = launch(["-tab", "shop", "-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopHoldRead"], look)
            let bar = element(before, "shopSizeBar")
            XCTAssertTrue(bar.waitForExistence(timeout: 30), "the bar")
            settle(3)
            keep(before, "10-store-find-my-size", look)
            before.terminate()

            let app = launch(["-firstRun", "-welcomed", "-tab", "shop", "-shopFixture", Self.fixture, "-shopBody", "32/38"], look)
            let answered = element(app, "shopSizeBar")
            XCTAssertTrue(answered.waitForExistence(timeout: 30))
            let read = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS[c] %@", "32"), object: answered)
            _ = XCTWaiter().wait(for: [read], timeout: 60)
            settle(1.5)
            keep(app, "11-store-size-first-time-hint", look)
            if app.buttons["hintGotIt"].exists { app.buttons["hintGotIt"].firstMatch.tap() }
            settle()
            keep(app, "12-store-your-size", look)
            answered.tap()
            if app.buttons["shopCardDone"].waitForExistence(timeout: 10) {
                settle(1.5)
                keep(app, "13-store-card", look)
                app.buttons["shopCardDone"].tap()
            }
            app.terminate()

            let ask = launch(["-tab", "shop", "-shopFixture", Self.fixture], look)
            XCTAssertTrue(element(ask, "shopSizeBar").waitForExistence(timeout: 30))
            settle(3)
            keep(ask, "14-store-add-measurements", look)
            ask.terminate()
        }
    }

    // MARK: A store's pop-up

    func test5StorePopup() {
        eachAppearance { look in
            let app = launch(["-tab", "shop", "-shopFixture", Self.fixture, "-shopBody", "32/38", "-shopPopup"], look)
            let no = app.webViews.buttons["No thanks"]
            XCTAssertTrue(no.waitForExistence(timeout: 40), "the store's pop-up")
            settle(2)
            keep(app, "15-store-popup", look)
            // The app's own buttons answer with the pop-up up.
            XCTAssertTrue(app.buttons["shopStores"].isHittable, "Stores can be tapped over a pop-up")
            let yes = app.webViews.buttons["Yes, take the survey"]
            if yes.exists {
                yes.tap()
                XCTAssertTrue(app.buttons["shopPopupDone"].waitForExistence(timeout: 15), "the survey's window, with Done")
                settle(1.5)
                keep(app, "16-store-popup-window", look)
                let close = app.webViews.buttons["Close survey"]
                if close.waitForExistence(timeout: 10) {
                    close.tap()
                    let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: app.buttons["shopPopupDone"])
                    XCTAssertEqual(XCTWaiter().wait(for: [gone], timeout: 10), .completed, "the survey's own Close closed its window")
                }
                settle()
                keep(app, "17-store-after-popup", look)
            }
            app.terminate()
        }
    }

    // MARK: My sizes

    func test6MySizes() {
        eachAppearance { look in
            let app = launch(["-tab", "mysizes", "-myBody", "32/38"], look)
            XCTAssertTrue(element(app, "mySizesYourSize").waitForExistence(timeout: 30))
            settle()
            keep(app, "18-my-sizes", look)
            app.terminate()
        }
    }
}
