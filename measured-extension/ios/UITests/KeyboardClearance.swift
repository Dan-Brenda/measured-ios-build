// Phase 415: a big button must sit above the keyboard and its bar (the Next, Done or
// "See my size" row above the keys), never under them. Run 38121979076 found the
// welcome's "See my size" under the keyboard's bar: a tap on it reached the bar.

import XCTest

extension XCTestCase {
    /// Fails, naming the button, when it sits under the keyboard or the keyboard's bar.
    /// Nothing to check with the keyboard away.
    func assertClearOfKeyboard(_ app: XCUIApplication, _ button: XCUIElement, _ what: String) {
        let keyboard = app.keyboards.firstMatch
        guard keyboard.exists, button.exists else { return }
        let keys = keyboard.frame
        // The keyboard's bar: its own buttons, just above the keys.
        let bar = app.buttons.matching(NSPredicate(format: "label IN %@", ["Next", "Done", "See my size"])).allElementsBoundByIndex
            .filter { $0.identifier != button.identifier && $0.frame.maxY <= keys.minY + 1 && $0.frame.minY >= keys.minY - 80 }
        let top = (bar.map { $0.frame.minY }.min() ?? keys.minY + 6) - 6
        XCTAssertLessThanOrEqual(button.frame.maxY, top, "\(what) sits above the keyboard and its bar (the button \(button.frame), the bar from \(top))")
    }
}
