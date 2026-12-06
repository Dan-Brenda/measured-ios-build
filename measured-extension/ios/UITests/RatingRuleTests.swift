// Phase 476 (Dan's answers of 2026-11-09, "add the real Swift test"): the real RatingRule (ios/Rating/RatingRule.swift,
// built into this bundle too) on every row of the one table of cases, RatingCases.json. No app is launched: it is a
// plain unit test that lives with the UI tests, the project's one test bundle. ios/ratingPrompt.test.js runs the same
// rows on the rule's text without a Mac; this is the proof, first run in the next release's Mac run.

import XCTest

final class RatingRuleTests: XCTestCase {
    private func rows() throws -> [[String: Any]] {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "RatingCases", withExtension: "json"))
        let table = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        return try XCTUnwrap(table["cases"] as? [[String: Any]])
    }

    /// Every row: whether it counts as a listing or brand that gave her a size, and whether the app asks.
    func testEveryRowOfTheTable() throws {
        let rows = try rows()
        XCTAssertGreaterThanOrEqual(rows.count, 20, "the whole table")
        for row in rows {
            let name = try XCTUnwrap(row["name"] as? String)
            let rating = try XCTUnwrap(row["rating"] as? String, name)
            let sizeShown = try XCTUnwrap(row["sizeShown"] as? Bool, name)
            let soldOut = try XCTUnwrap(row["soldOut"] as? Bool, name)
            let suggested = try XCTUnwrap(row["suggested"] as? Bool, name)
            let count = try XCTUnwrap(row["count"] as? Int, name)
            let days = row["days"] as? Double
            XCTAssertEqual(days == nil, row["days"] is NSNull, "days is a number or null: \(name)")
            let lastAsked = row["lastAsked"] as? String
            XCTAssertEqual(lastAsked == nil, row["lastAsked"] is NSNull, "lastAsked is words or null: \(name)")
            let version = try XCTUnwrap(row["version"] as? String, name)
            let busy = try XCTUnwrap(row["busy"] as? Bool, name)
            let counts = try XCTUnwrap(row["counts"] as? Bool, name)
            let ask = try XCTUnwrap(row["ask"] as? Bool, name)
            XCTAssertEqual(RatingRule.gaveASize(rating: rating, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested), counts, "counts: \(name)")
            XCTAssertEqual(RatingRule.shouldAsk(rating: rating, sizeShown: sizeShown, soldOut: soldOut, suggested: suggested, sizedCount: count,
                                                daysSinceFirstOpen: days, lastAskedVersion: lastAsked, version: version, busy: busy), ask, "ask: \(name)")
        }
    }

    /// The thresholds Dan set: the third listing or brand, three days.
    func testThresholds() {
        XCTAssertEqual(RatingRule.sizesNeeded, 3)
        XCTAssertEqual(RatingRule.daysNeeded, 3.0)
    }
}
