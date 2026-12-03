// Phase 502 (Dan's round 3, RULEBOOK 497.9; Dan's ANSWERS_502_FOCUSED1.md and a Claude Fable review of the timing,
// 2026-11-15): the size bar's read clock, pure. It is told the time, whether WebKit says the page is loading and when the
// model says that load began, and says what the bar does now: wait ("Finding your size / Waiting for the page to finish
// loading."), read the card, say "This page is slow to load." (and the read ends), or give up (the card's last reading,
// or "Your size couldn't be read here.").
//
// - Once the page has loaded, 30 seconds to read; they start again each time the page loads again.
// - Slow once the page has been loading 90 seconds, counted from when the load the read first saw began, never moved by
//   a later load (the review's finding 3: a page that loaded again every 20 seconds kept the bar finding forever).
// - A loaded page's read gives up at 120 seconds even when its 30 keep starting again (finding 3 again). While loading,
//   the 90 always comes first: the read first sees loading within its first 30 seconds or not at all.
// - Dan (ANSWERS_502_RUN4.md): having given up ("Your size couldn't be read here."), the card is still watched for 120
//   seconds (late), and an answer it settles on replaces the failure line; the watch stops (stop) at 120 or as soon as
//   the page loads again, so a late answer never lands on a reloaded page. A new page or a new read ends it in the model.
//
// In the Rating folder so the test bundle builds it too (as RatingRule): UITests/ShopReadClockTests.swift runs it on
// every row of ShopReadClockCases.json; ios/shopReadClock.test.js runs the same rows on this text without a Mac, through
// a translator that knows only the kinds of line written here. Keep to them.

enum ShopReadStep: String {
    case wait, read, slow, giveUp, late, stop
}

struct ShopReadClock {
    static let readSeconds = 30.0
    static let slowPageSeconds = 90.0
    static let lateSeconds = 120.0

    let start: Double
    var loadingSince: Double? = nil
    var readFrom: Double
    var waited = false
    var gaveUpAt: Double? = nil

    init(start: Double) {
        self.start = start
        self.readFrom = start
    }

    mutating func step(now: Double, loading: Bool, loadStarted: Double?) -> ShopReadStep {
        if gaveUpAt != nil {
            if loading {
                return .stop
            }
            if now - (gaveUpAt ?? now) >= Self.lateSeconds {
                return .stop
            }
            return .late
        }
        if loading {
            if loadingSince == nil {
                loadingSince = loadStarted ?? now
            }
            waited = true
            if now - (loadingSince ?? now) >= Self.slowPageSeconds {
                return .slow
            }
            return .wait
        }
        if waited {
            waited = false
            readFrom = now
        }
        if now - readFrom >= Self.readSeconds {
            gaveUpAt = now
            return .giveUp
        }
        if now - start >= Self.readSeconds + Self.slowPageSeconds {
            gaveUpAt = now
            return .giveUp
        }
        return .read
    }

    // Run 4's Part 2: the card settled on "couldn't be read" before the 30 seconds ran out; the bar gives up now, and the
    // card is watched on as after any giving up.
    mutating func gaveUp(now: Double) -> ShopReadStep {
        gaveUpAt = now
        return .giveUp
    }
}
