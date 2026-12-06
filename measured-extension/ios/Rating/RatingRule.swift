// Phase 476 (Dan's brief, "Apple's rating prompt in the app, at a good moment", and his answers of 2026-11-09):
// when the app may ask iOS for Apple's rating prompt. Pure: no clock, no file, no screen. RatingPrompt.swift
// (in App/) gathers the facts and makes the one call; this only decides.
//
// Built into the app and into the UI tests' bundle, where RatingRuleTests runs it on every row of
// RatingCases.json, the one table of cases (ios/ratingPrompt.test.js runs the same rows on this file's own
// text, translated, so it keeps to a few plain kinds of line: a constant, a guard, a return).

import Foundation

enum RatingRule {
    /// The ratings that may ask: Best Match and Strong Match, the card's own words (src/badgeCopy.js).
    static let goodRatings = ["Best Match", "Strong Match"]
    /// The card's badges that are not a rating of her size: a refusal or no size of hers.
    static let refusals = ["Not carried here", "Not on their chart", "Outside standard sizes", "Not a bra size", "Between chart sizes"]
    /// Listings and brands that gave her a size, this one counted, and days since the app first opened.
    static let sizesNeeded = 3
    static let daysNeeded = 3.0

    /// Whether a listing or brand gave her a size, whatever its rating: a size on screen, hers, not sold out,
    /// and not a refusal's closest size.
    static func gaveASize(rating: String, sizeShown: Bool, soldOut: Bool, suggested: Bool) -> Bool {
        guard sizeShown && !soldOut && !suggested else { return false }
        guard !refusals.contains(rating) else { return false }
        return true
    }

    /// Whether to ask now: a Best or Strong Match on her own size, in stock; the third listing or brand that gave a
    /// size; three days after the first open; not yet asked in this version; and she isn't busy.
    static func shouldAsk(rating: String, sizeShown: Bool, soldOut: Bool, suggested: Bool, sizedCount: Int, daysSinceFirstOpen: Double?, lastAskedVersion: String?, version: String, busy: Bool) -> Bool {
        guard goodRatings.contains(rating) else { return false }
        guard sizeShown && !soldOut && !suggested else { return false }
        guard sizedCount >= sizesNeeded else { return false }
        guard let days = daysSinceFirstOpen, days >= daysNeeded else { return false }
        guard lastAskedVersion != version else { return false }
        guard !busy else { return false }
        return true
    }
}
