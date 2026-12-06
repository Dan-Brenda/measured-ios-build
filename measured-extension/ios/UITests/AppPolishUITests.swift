// Phase 459 (Dan's brief, app polish, from build 96, 2026-10-23): Home and the Shop tab,
// checked by the 1.0.5 release build's run in the simulator (there is no Mac here, so
// these first run there). Every launch keeps nothing on disk (MySizesProbe.swift), and
// no test reaches a live store (-shopOffline). Each test keeps screenshots, named for
// the device, for Dan's check in light and dark.
//
//   10. Home's store tiles show full names, on two lines where they need them.
//   11. Favorites before Recent on Home and the Shop tab, a favorite never repeated.
//   12. Home's button to the My sizes tab says "My sizes".
//   13. The Shop tab's welcome is one line once she has opened a store; "Delete my
//       saved data" brings the full one back.
//   14. Quick filters under the banner; a store may sit in more than one.
//   And Home and the Shop tab in light mode as well as dark, at the largest text.
//
// Phase 502 (UX-3+4, round 3): items 12 to 14 changed with the redesign. Home's third card, "Your size at each brand",
// opens My sizes; the Shop tab's welcome gave way to the "Where it works" band, whose "See all" goes to the A to Z list
// ("Open any bra; your size shows at the bottom of the page." leaves the top); the chips became Browse tiles, each
// opening its list.

import XCTest

final class AppPolishUITests: XCTestCase {
    /// Her favorites and recent stores, the longest names on the list among them (Target
    /// is both a favorite and recent, so Recent must leave it out).
    static let places = #"{"favourites":["victoriassecret","target","breastfeedingsupply"],"recent":["target","kiki","walmart"],"welcomed":true}"#

    override func setUp() {
        continueAfterFailure = false
    }

    private var device: String { UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone" }

    private func launch(_ extra: [String] = [], tab: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-tab", tab] + extra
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

    /// Before the final 1.1.0 build (PRE_FINAL_BUILD.md, Part 1; Phase 534): in builds 135, 136 and 139, always on the iPhone
    /// and soon after a store's page opened, a Stores tap inside the button (no pressed state) left the app on the page
    /// (build 139, ShopUITests.testSearchTheStores: 30 s); in build 136 one more tap brought the stores list in 1.2 s. Dan
    /// checked by hand: the app goes back. So a Stores tap here waits until Stores can be tapped, then waits 15 s for what
    /// the test expects next; if it hasn't shown, Stores is tapped again (up to twice, each its own step in the results)
    /// and waited for as long as a slow screen, then asserted. What each test checks afterwards is unchanged.
    private func backToStores(_ app: XCUIApplication, until shown: XCUIElement, _ message: String) {
        let stores = app.buttons["shopStores"]
        XCTAssertTrue(stores.waitForExistence(timeout: 15), "Stores, at the top left")
        let tappable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: stores)
        _ = XCTWaiter().wait(for: [tappable], timeout: 10)
        stores.tap()
        var again = 0
        while !shown.waitForExistence(timeout: 15) && again < 2 {
            again += 1
            XCTContext.runActivity(named: "What Stores opens hadn't shown; Stores tapped again (\(again))") { _ in
                if stores.exists && stores.isHittable { stores.tap() }
            }
        }
        XCTAssertTrue(shown.waitForExistence(timeout: 60), message)
    }

    private func wait(_ element: XCUIElement, _ format: String, _ args: CVarArg..., timeout: TimeInterval) -> Bool {
        let done = XCTNSPredicateExpectation(predicate: NSPredicate(format: format, argumentArray: args), object: element)
        return XCTWaiter().wait(for: [done], timeout: timeout) == .completed
    }

    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    /// Items 10, 11 and 12 on Home: every store's full name, favorites first and not
    /// repeated in Recent, and "My sizes" opening the My sizes tab; in light and dark, at
    /// normal and the largest text.
    func testHomeStoresAndMySizesButton() throws {
        for appearance in ["light", "dark"] {
            for (size, extra) in [("normal", [String]()), ("largest", Self.largest)] {
                let app = launch(["-myBody", "32/38", "-shopOffline", "-shopPlaces", Self.places, "-appearance", appearance] + extra, tab: "home")
                XCTAssertTrue(app.staticTexts["homeYourSize"].waitForExistence(timeout: 60))
                let favourites = element(app, "homeFavourites")
                let recent = element(app, "homeRecent")
                // Phase 461 (build 98's run, the largest text): the two rows "existed" at once while the size card
                // filled the screen, so nothing was scrolled and the lazy grid hadn't made Target's tile yet; scrolled
                // until a tile in each row can be tapped, and each row checked while it is on screen.
                let firstFavourite = favourites.buttons["homeStore-target"]
                var tries = 0
                while !(firstFavourite.exists && firstFavourite.isHittable) && tries < 12 { app.swipeUp(); tries += 1 }
                XCTAssertTrue(favourites.exists, "favorite stores (\(appearance), \(size) text)")
                XCTAssertTrue(firstFavourite.exists, "Target, a favorite")
                let lastRecent = recent.buttons["homeStore-kiki"]
                tries = 0
                while !(lastRecent.exists && lastRecent.isHittable) && tries < 8 { app.swipeUp(); tries += 1 }
                XCTAssertTrue(recent.exists && lastRecent.exists, "recent stores (\(appearance), \(size) text)")
                XCTAssertLessThan(favourites.frame.minY, recent.frame.minY, "Favorites before Recent")
                XCTAssertFalse(recent.buttons["homeStore-target"].exists, "a favorite isn't repeated in Recent")
                for (id, name) in [("victoriassecret", "Victoria's Secret"), ("breastfeedingsupply", "Breastfeeding Supply"), ("kiki", "Kiki de Montparnasse")] {
                    let tile = app.buttons["homeStore-\(id)"]
                    // Phase 461 (build 97's run): Home's card grew in Phase 460, so a tile may start below the fold;
                    // brought on screen (either way) before its frame is checked. Build 99's run (iPad, the largest
                    // text): a tile can be tappable while half below the window's edge, so it is scrolled until the
                    // whole tile is on screen; a tile wider than the window still fails the check below.
                    let window = app.windows.firstMatch
                    var moves = 0
                    while !(tile.exists && window.frame.contains(tile.frame)) && moves < 8 { app.swipeUp(); moves += 1 }
                    moves = 0
                    while !(tile.exists && window.frame.contains(tile.frame)) && moves < 8 { app.swipeDown(); moves += 1 }
                    XCTAssertTrue(tile.exists, "\(name) on Home")
                    // The name in full (two lines where it needs them, the screenshot shows it whole), then on a
                    // favorite's card its line (Phase 502's shelf), and the tile inside the window.
                    XCTAssertTrue(tile.label == name || tile.label.hasPrefix("\(name), "), "\(name), in full: \(tile.label)")
                    XCTAssertTrue(app.windows.firstMatch.frame.contains(tile.frame), "\(name)'s tile fits the window")
                }
                keep(app, "home-stores-\(appearance)-\(size)-text")
                app.terminate()
            }
        }
        let app = launch(["-myBody", "32/38"], tab: "home")
        let button = app.buttons["homeEveryBrand"]
        XCTAssertTrue(button.waitForExistence(timeout: 60))
        // Phase 502: the third job card, which "My sizes" on the size card gave way to.
        XCTAssertEqual(button.label, "Your size at each brand", "the job, named")
        XCTAssertEqual(element(app, "homeSizeCard").buttons.matching(NSPredicate(format: "label == %@", "My sizes")).count, 0, "My sizes left her size (the tab bar keeps its own)")
        button.tap()
        XCTAssertTrue(app.staticTexts["mySizesYourSize"].waitForExistence(timeout: 60), "it opens the My sizes tab")
    }

    /// Item 11 on the Shop tab: Favorites before Recent, a favorite never repeated in Recent.
    func testShopFavoritesBeforeRecent() {
        let app = launch(["-shopOffline", "-shopPlaces", Self.places], tab: "shop")
        let favourites = element(app, "shopFavourites")
        let recent = element(app, "shopRecent")
        XCTAssertTrue(favourites.waitForExistence(timeout: 30))
        XCTAssertTrue(recent.exists)
        XCTAssertLessThan(favourites.frame.minY, recent.frame.minY, "Favorites before Recent")
        XCTAssertTrue(favourites.buttons["shopStore-Target"].exists)
        XCTAssertFalse(recent.buttons["shopStore-Target"].exists, "a favorite isn't repeated in Recent")
        keep(app, "shop-favourites-before-recent")
    }

    /// Phase 502 (RULEBOOK 497.2): the top of Shop is the "Where it works" band, in rose, before and after she has
    /// opened a store; "Open any bra; your size shows at the bottom of the page." is gone from it (the first-time hints
    /// keep it); "See all" goes to the A to Z list; "In a store? Scan a tag" stays under the band.
    func testShopBandSeeAllGoesToTheList() {
        let app = launch(["-myBody", "32/38", "-shopOffline"], tab: "shop")
        let band = element(app, "shopBand")
        XCTAssertTrue(band.waitForExistence(timeout: 30), "Where it works, at the top")
        XCTAssertTrue(band.label.hasPrefix("Where it works: Amazon, Walmart, Target, "), band.label)
        XCTAssertTrue(band.label.hasSuffix(" and many more. See all stores."), band.label)
        XCTAssertGreaterThan(element(app, "shopScanTag").frame.minY, band.frame.maxY - 1, "the scan row under the band")
        XCTAssertEqual(app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Open any bra; your size shows at the bottom of the page.")).count, 0, "the old line left the top")
        keep(app, "shop-band")
        let first = app.buttons["shopStore-Adore Me"]
        XCTAssertTrue(first.exists, "the A to Z list's first store")
        band.tap()
        var tries = 0
        while !(first.isHittable && app.windows.firstMatch.frame.contains(first.frame)) && tries < 10 {
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
            tries += 1
        }
        XCTAssertTrue(first.isHittable && app.windows.firstMatch.frame.contains(first.frame), "See all: the A to Z list, from its first store")
        keep(app, "shop-band-see-all")
        // The index: a letter goes to its stores (not drawn at the largest text).
        let s = app.buttons["shopIndex-S"]
        XCTAssertTrue(s.exists, "the index")
        s.tap()
        let savage = app.buttons["shopStore-Savage X Fenty"]
        tries = 0
        while !(savage.isHittable && app.windows.firstMatch.frame.contains(savage.frame)) && tries < 10 {
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
            tries += 1
        }
        XCTAssertTrue(savage.isHittable, "S: the first S store in view")
        keep(app, "shop-index-s")
        // After a store, the band is still the top.
        savage.tap()
        let title = app.buttons["shopPageTitle"]
        XCTAssertTrue(wait(title, "label CONTAINS %@", "savagex", timeout: 15), "the store opened: \(title.label)")
        backToStores(app, until: element(app, "shopHome"), "the stores list, after Stores")
        XCTAssertTrue(element(app, "shopBand").waitForExistence(timeout: 10), "the band after a store, as before one")
    }

    /// Item 14, Phase 502 (RULEBOOK 497.4, 501.8): the Browse tiles, under the band, each naming its stores and opening
    /// its list; a store may sit in more than one; Big stores is Amazon, Walmart and Target (not department stores);
    /// the Plus size list says what it holds. Phase 464 (item 5): a list holds only the stores mainly of its kind.
    func testShopTilesOpenTheirLists() {
        let app = launch(["-shopOffline"], tab: "shop")
        let browse = element(app, "shopBrowse")
        XCTAssertTrue(browse.waitForExistence(timeout: 30), "Browse")
        XCTAssertGreaterThan(browse.frame.minY, element(app, "shopBand").frame.maxY - 1, "under the band")
        XCTAssertEqual(element(app, "shopTile-big").label, "Big stores: Amazon, Walmart and Target.", "three stores, so no \"and more\"")
        XCTAssertEqual(element(app, "shopTile-department").label, "Department stores: Macy's, Nordstrom, Kohl's and more.")
        for (tile, inside, outside) in [("sports", "Nike", "Amazon"), ("nursing", "Momcozy", "Nike"), ("nursing", "Kindred Bravely", "Gymshark"), ("big", "Amazon", "Macy's"), ("department", "JCPenney", "Amazon"), ("offPrice", "TJ Maxx", "Amazon"), ("plus", "Torrid", "Nike")] {
            // Phase 520 (the pre-run review, Part 2): with the flag on, the Shopping for tiles push Browse down, so a tile can
            // sit under "Find your store" at the bottom: brought clear of it first (up or down), then tapped.
            let target = element(app, "shopTile-\(tile)")
            let find = element(app, "shopFindYourStore")
            // Phase 523 (the pre-run review, finding 3; run 46114177126): with Shop's option 1 the tiles are taller, and the
            // lazy grid unmakes a tile scrolled far past, above as well as below. Back from the nursing list, Big stores was
            // above the screen and not made, and the scroll went on down. So each tile starts from Shop's top (the band in
            // view), is scrolled down to, slowly, until it is made, then brought clear of "Find your store" (its frame read
            // only once it exists).
            let band = element(app, "shopBand")
            var tops = 0
            while !(band.exists && band.frame.minY >= app.windows.firstMatch.frame.minY - 1) && tops < 12 {
                app.swipeDown(velocity: .slow)
                tops += 1
            }
            // Once the tile has been made, it going unmade again means a swipe carried it past the top: back down (the
            // pre-run review's finding 1).
            var moves = 0
            var seen = false
            while moves < 14 && !(target.exists && target.isHittable && (!find.exists || target.frame.maxY < find.frame.minY - 4)) {
                if target.exists { seen = true }
                if !target.exists {
                    if seen { app.swipeDown(velocity: .slow) } else { app.swipeUp(velocity: .slow) }
                } else if find.exists && target.frame.maxY >= find.frame.minY - 4 { app.swipeUp(velocity: .slow) } else { app.swipeDown(velocity: .slow) }
                moves += 1
            }
            XCTAssertTrue(target.exists, "the \(tile) tile")
            target.tap()
            let list = element(app, "shopTileList")
            XCTAssertTrue(list.waitForExistence(timeout: 10), "\(tile) opens its list")
            XCTAssertTrue(list.buttons["shopStore-\(inside)"].exists, "\(inside) in \(tile)")
            XCTAssertFalse(list.buttons["shopStore-\(outside)"].exists, "\(outside) not in \(tile)")
            if tile == "plus" {
                XCTAssertEqual(element(app, "shopTileListLine").label, "Stores that carry bras in larger bands.", "the Plus size list's line")
            }
            keep(app, "shop-tile-\(tile)")
            app.navigationBars.buttons.firstMatch.tap()
            XCTAssertTrue(element(app, "shopBrowse").waitForExistence(timeout: 10), "back to the stores")
        }
    }

    /// Light mode as well as dark (Dan uses dark): the Shop tab's home, at normal and the
    /// largest text, for the release build's check of contrast and cut-off text.
    func testShopHomeInEachAppearanceAndTextSize() {
        for appearance in ["light", "dark"] {
            for (size, extra) in [("normal", [String]()), ("largest", Self.largest)] {
                let app = launch(["-shopOffline", "-shopPlaces", Self.places, "-appearance", appearance] + extra, tab: "shop")
                XCTAssertTrue(element(app, "shopHome").waitForExistence(timeout: 30))
                keep(app, "shop-home-\(appearance)-\(size)-text")
                app.swipeUp()
                keep(app, "shop-home-\(appearance)-\(size)-text-scrolled")
                app.terminate()
            }
        }
    }
}
