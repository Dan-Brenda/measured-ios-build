// Phase 520 (Fix C of the 1.1.0 audit; F6.9, and Fix D's note in SWIM_UNDERWEAR_PLAN.md's Open questions): the screens the
// help pages' pictures of Home and the in-app guide's "Shopping inside the app" pictures are cut from, recorded in the
// PR's own Mac run, as the app ships (the swimUnderwear flag on, the source's own; no -swimUnderwear argument). Each
// screenshot is kept with GuideScreenProbe's sidecar (`guide-<device>-<name>.json`: the outlined elements' frames), so
// audits/help-pictures.py draws its outlines from them ("marks": "probe"). It records and checks only that each screen is
// there; GuideScreenProbe (the "record guide" run) is Phase 431's, gated off, and names elements Home no longer has.
// Demo body only: 32" underbust, 38" bust; no store is reached (-shopOffline).
//
// Element lookups follow the passing tests': the tabs as GuideScreenProbe.tab() finds them (ShopUITests' tab names), job
// cards and tiles by identifier through descendants(matching: .any) (AppFeaturesUITests' element()), My sizes' search as
// GuideScreenProbe takes it (searchFields.firstMatch). No store page is on screen, so nothing meets a saved page's own.

import XCTest

final class HelpPicturesProbe: XCTestCase {
    private static let tabNames = ["Home", "Shop", "Saved", "My sizes", "About"]

    override func setUp() {
        continueAfterFailure = true
        XCUIDevice.shared.orientation = .portrait
    }

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-welcomed", "-shopOffline"] + extra
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "the app came to the front")
        return app
    }

    private func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }

    /// GuideScreenProbe.tab(): the tab bar's item, found beside Home (or About) on the same row.
    private func tab(_ app: XCUIApplication, _ name: String) -> XCUIElement? {
        let found = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", Self.tabNames)).allElementsBoundByIndex
            .filter { $0.exists && $0.isHittable }
        guard let anchor = found.first(where: { $0.label == "Home" }) ?? found.first(where: { $0.label == "About" }) else { return nil }
        return found.first { $0.label == name && abs($0.frame.midY - anchor.frame.midY) < 30 }
    }

    /// GuideScreenProbe.keep(): the whole screen, and the frames of `marks` beside it (points, with the screen's scale).
    private func keep(_ name: String, marks: [XCUIElement] = []) {
        let shot = XCUIScreen.main.screenshot()
        let picture = XCTAttachment(screenshot: shot)
        picture.name = "help-\(device)-\(name).png"
        picture.lifetime = .keepAlways
        add(picture)
        var frames: [[String: Any]] = []
        for mark in marks where mark.exists {
            let f = mark.frame
            frames.append(["label": mark.label, "x": Double(f.minX), "y": Double(f.minY), "w": Double(f.width), "h": Double(f.height)])
        }
        let info: [String: Any] = [
            "name": name, "device": device,
            "width": Double(shot.image.size.width), "height": Double(shot.image.size.height), "scale": Double(shot.image.scale),
            "marks": frames,
        ]
        if let data = try? JSONSerialization.data(withJSONObject: info, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) {
            let note = XCTAttachment(string: text)
            note.name = "help-\(device)-\(name).json"
            note.lifetime = .keepAlways
            add(note)
        }
    }

    /// Home, light and dark, with "Shop online" outlined (help.js's home, home-start and home-dark; RULEBOOK words H1, H2),
    /// and its tab bar with Shop outlined (the guide's shop-tab).
    func testHomeForTheHelpPages() {
        for appearance in ["light", "dark"] {
            let app = launch(["-tab", "home", "-myBody", "32/38", "-appearance", appearance])
            let size = element(app, "homeYourSize")
            XCTAssertTrue(size.waitForExistence(timeout: 60), "Home with her size (\(appearance))")
            sleep(1)
            if appearance == "light" {
                let shopOnline = element(app, "homeStartShopping")
                XCTAssertTrue(shopOnline.exists, "Shop online")
                keep("home", marks: [shopOnline])
                keep("tab", marks: tab(app, "Shop").map { [$0] } ?? [])
            } else {
                keep("home-dark")
            }
            app.terminate()
        }
    }

    /// My sizes' list (help.js's mysizes-list; H2).
    func testMySizesForTheHelpPages() {
        let app = launch(["-tab", "mysizes", "-myBody", "32/38"])
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 60), "My sizes' list")
        sleep(3)
        keep("mysizes-list", marks: [search])
    }

    /// The Shop tab's home, its Big stores tile (Amazon, Walmart, Target) and "Find your store" outlined (the guide's
    /// shop-stores: "Tap a store, like Amazon, or search for one at the bottom", E28's words, kept).
    func testShopHomeForTheGuide() {
        let app = launch(["-tab", "shop"])
        XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30), "the Shop home")
        let find = element(app, "shopFindYourStore")
        let big = element(app, "shopTile-big")
        XCTAssertTrue(find.waitForExistence(timeout: 10), "Find your store")
        sleep(1)
        keep("shop-stores", marks: [big, find])
    }
}
