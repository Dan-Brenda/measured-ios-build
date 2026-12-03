// Phase 502 (Dan, ANSWERS_502_FOCUSED1.md, and the Claude Fable review of the size bar's timing, 2026-11-15): the real
// ShopReadClock (ios/Rating/ShopReadClock.swift, built into this bundle too) on every row of the one table of cases,
// ShopReadClockCases.json. No app is launched: a plain unit test that lives with the UI tests, as RatingRuleTests does.
// ios/shopReadClock.test.js runs the same rows on the clock's text without a Mac; this is the proof, in the Mac run.

import XCTest

final class ShopReadClockTests: XCTestCase {
    private func cases() throws -> [[String: Any]] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "ShopReadClockCases", withExtension: "json"))
        let table = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        return try XCTUnwrap(table["cases"] as? [[String: Any]])
    }

    /// Every case: each sample's step; a read ends at its first slow or stop, its last sample; and once it has given up,
    /// only late (the card still watched, Dan's ANSWERS_502_RUN4.md) or stop follow.
    func testEveryCaseOfTheTable() throws {
        let rows = try cases()
        XCTAssertGreaterThanOrEqual(rows.count, 10, "the whole table")
        for row in rows {
            let name = try XCTUnwrap(row["name"] as? String)
            let samples = try XCTUnwrap(row["samples"] as? [[Any]], name)
            var clock = ShopReadClock(start: 0)
            var before: ShopReadStep?
            for (index, sample) in samples.enumerated() {
                XCTAssertEqual(sample.count, 4, "four values a sample: \(name)")
                let t = try XCTUnwrap((sample[0] as? NSNumber)?.doubleValue, name)
                let loading = try XCTUnwrap(sample[1] as? Bool, name)
                let loadStarted = (sample[2] as? NSNumber)?.doubleValue
                XCTAssertEqual(loadStarted == nil, sample[2] is NSNull, "a time or null: \(name)")
                let expected = try XCTUnwrap(sample[3] as? String, name)
                let step = clock.step(now: t, loading: loading, loadStarted: loadStarted)
                XCTAssertEqual(step.rawValue, expected, "\(name), at \(t) s")
                if step == .slow || step == .stop {
                    XCTAssertEqual(index, samples.count - 1, "the read ends at its last sample: \(name), at \(t) s")
                }
                if before == .giveUp || before == .late {
                    XCTAssertTrue(step == .late || step == .stop, "after giving up, late or stop: \(name), at \(t) s")
                }
                if step == .late {
                    XCTAssertTrue(before == .giveUp || before == .late, "late only after giving up: \(name), at \(t) s")
                }
                before = step
            }
        }
    }

    /// Given up early (the card settled on "couldn't be read" inside the 30 seconds): late for 120 s from then, then stop;
    /// or stop as soon as the page loads again.
    func testGivingUpEarly() {
        var clock = ShopReadClock(start: 0)
        var steps: [ShopReadStep] = []
        steps.append(clock.step(now: 1, loading: false, loadStarted: nil))
        steps.append(clock.gaveUp(now: 5))
        steps.append(clock.step(now: 5.2, loading: false, loadStarted: nil))
        steps.append(clock.step(now: 124.9, loading: false, loadStarted: nil))
        steps.append(clock.step(now: 125, loading: false, loadStarted: nil))
        XCTAssertEqual(steps, [.read, .giveUp, .late, .late, .stop])
        var reloaded = ShopReadClock(start: 0)
        var then: [ShopReadStep] = []
        then.append(reloaded.step(now: 1, loading: false, loadStarted: nil))
        then.append(reloaded.gaveUp(now: 5))
        then.append(reloaded.step(now: 6, loading: true, loadStarted: 6))
        XCTAssertEqual(then, [.read, .giveUp, .stop])
    }

    /// The approved limits (RULEBOOK 497.9): 30 seconds to read once loaded, slow at 90; and the card watched 120 more
    /// after giving up (Dan, ANSWERS_502_RUN4.md).
    func testLimits() {
        XCTAssertEqual(ShopReadClock.readSeconds, 30.0)
        XCTAssertEqual(ShopReadClock.slowPageSeconds, 90.0)
        XCTAssertEqual(ShopReadClock.lateSeconds, 120.0)
    }
}
