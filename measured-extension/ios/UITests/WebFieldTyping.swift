// Phase 411 (Dan's request, 2026-10-09): typing into a field inside a web view.
// MeasuredSizeUITests.testCalculatorAnswersOffline() flaked on the iPhone
// simulator in the "iOS app" run #37: typeText failed at its first field with
// "Neither element nor any descendant has keyboard focus", because the tap
// landed before the web view had finished drawing the page, so the field never
// took focus. A field in a web view is in the accessibility tree before it can
// take focus, so waiting for it to exist is not enough.
//
// tapAndType() taps the field, then waits until the field itself has keyboard
// focus, or a keyboard appears that wasn't up before the tap (a simulator with
// a hardware keyboard connected shows none, so focus is the check that counts),
// tapping once more if neither happens. It fails the test there, saying so,
// rather than typing into nothing. What each test checks afterwards is unchanged.

import XCTest

extension XCUIElement {
    /// Whether this element has keyboard focus (XCUIElement's own attribute,
    /// read by key; it is not in the public API).
    var measuredHasKeyboardFocus: Bool {
        (value(forKey: "hasKeyboardFocus") as? Bool) ?? false
    }

    /// Taps a web-view field and types into it once it has keyboard focus,
    /// retrying the tap once. `app` is the application whose keyboard appears.
    func tapAndType(_ text: String, in app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        let keyboardWasUp = app.keyboards.count > 0
        func focused(within seconds: TimeInterval) -> Bool {
            let deadline = Date().addingTimeInterval(seconds)
            repeat {
                if measuredHasKeyboardFocus || (!keyboardWasUp && app.keyboards.count > 0) { return true }
                RunLoop.current.run(until: Date().addingTimeInterval(0.25))
            } while Date() < deadline
            return false
        }
        let hittable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == true AND isHittable == true"), object: self)
        _ = XCTWaiter().wait(for: [hittable], timeout: 15)
        tap()
        if !focused(within: 5) {
            tap() // the page was still drawing; once more
        }
        guard focused(within: 10) else {
            XCTFail("the field never took keyboard focus, so \"\(text)\" could not be typed", file: file, line: line)
            return
        }
        typeText(text)
    }
}

// Phase 537 (the public copy's Macs, about twice as slow as the private repository's): in run 47082684544 the iPad's
// FitAndShapeUITests.testTheCardsWhyNamesYourShape found the Shop card not open 10 s after the bar's tap, a test that
// passed everywhere else. Every test that opens the card from the size bar does it here: the tap, 15 s for the card,
// then, if it hasn't opened and the bar can still be tapped, one more tap (its own step in the results, with what the bar
// said, so a rescued run says so), then up to 30 s more. The bar's tap only sets the card to show (ShopBrowser
// barTapped()); but on the iPad the card is a popover, which a tap outside closes, so the second tap is sent only while
// the card is still not open. A wait and a tap only: what each test checks is unchanged.
extension XCUIElement {
    /// Taps this size bar and waits for its card's `done` button: true once the card is open.
    func measuredOpenCard(_ done: XCUIElement) -> Bool {
        tap()
        if done.waitForExistence(timeout: 15) { return true }
        let said = exists ? label : "no bar found"
        XCTContext.runActivity(named: "The card hadn't opened 15 s after the bar's tap (the bar said: \(said)); the bar tapped again") { _ in
            if !done.exists && exists && isHittable { tap() }
        }
        return done.waitForExistence(timeout: 30)
    }
}
