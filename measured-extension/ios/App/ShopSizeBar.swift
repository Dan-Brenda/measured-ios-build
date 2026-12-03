// Phase 412: the size bar (Dan's brief: "Her size without a tap"). A slim bar
// along the bottom of a page in the Shop tab: "Your size: 32F (your 32DDD)",
// the rating and its reason in plain words, and the stock line where the card
// has one. Everything on it is read from the extension's own card for that
// page (ios/shop/size-bar.js, ShopCard.readBar()); no sizing or wording of its
// own beyond the bar's few words for asking. Tapping it shows that card.
//
// Until Dan decides whether a listing may be read without her tap
// (ShopReading.automatic), the bar says "Find my size" first, and reads the
// page when she taps it. With nothing saved, it asks for her measurements.
//
// On iPhone the bar runs the width of the screen, above the buttons; on iPad
// it floats at the bottom of the page, and the card opens in a popover from it.

import SwiftUI

/// What ios/shop/size-bar.js read from the card.
struct ShopBarReading: Decodable, Equatable {
    let state: String
    let caption: String?
    let size: String?
    let struck: Bool?
    /// Phase 476: the size is the card's closest-size suggestion, never hers (data-suggestion), so Apple's
    /// rating prompt never follows it (RatingPrompt.swift). Absent on a card from before it.
    let suggested: Bool?
    let yours: String?
    /// Phase 429: beside a size that isn't hers, where the store labels hers
    /// differently, what hers is called there ("Your 38DDD is 38F here, not
    /// made in this bra."). Absent on a card from before it.
    let herNote: String?
    /// Phase 429: the fit shown with her letter ("Busty (E-H)" of "XL, Busty
    /// (E-H)"), which the bar puts on a line of its own so it never breaks.
    let fit: String?
    let badge: String?
    let tone: String?
    let reason: String?
    let stock: String?
    let stockIcon: String?
    let line: String?
    let note: String?
    /// The 1.1.0 audit (Phase 520, F6.1 / F4.4 / F11.1): on a swim or underwear card asking for a measurement she hasn't
    /// saved (size-bar.js's `ask`), the piece ("swim_bottom", "underwear", "one_piece", ...) and what it needs.
    let garment: String?
    let missing: [String]?

    private static func present(_ text: String?) -> String? {
        guard let text = text?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else { return nil }
        return text
    }

    /// The bar's first line: the card's size, or its rating where it shows no size ("Not a bra size").
    var title: String {
        if let size = Self.present(size) {
            if let caption = Self.present(caption) { return "\(caption): \(size)" }
            return size
        }
        return Self.present(badge) ?? Self.present(line) ?? ""
    }

    var sizeText: String? { Self.present(size) }
    var captionText: String? { Self.present(caption) }
    var yoursText: String? { Self.present(yours) }
    var herNoteText: String? { sizeText == nil ? nil : Self.present(herNote) }
    /// The fit, where the size ends with it.
    var fitText: String? {
        guard let size = sizeText, let fit = Self.present(fit), size.hasSuffix(", \(fit)") else { return nil }
        return fit
    }
    /// The size without its fit, large; the fit goes under it.
    var sizeMainText: String? {
        guard let size = sizeText else { return nil }
        guard let fit = fitText else { return size }
        return String(size.dropLast(fit.count + 2))
    }
    /// The rating beside the size, where there is a size (otherwise it is the title).
    var badgeText: String? { sizeText == nil ? nil : Self.present(badge) }

    /// The bar's second line: the rating's reason (or, with no rating, the
    /// card's own short line), then the stock line.
    var detail: String {
        var parts: [String] = []
        if let reason = Self.present(reason) {
            parts.append(reason)
        } else if let line = Self.present(line), line != title {
            parts.append(line)
        }
        if let stock = Self.present(stock) {
            parts.append([Self.present(stockIcon), stock].compactMap { $0 }.joined(separator: " "))
        }
        return parts.joined(separator: " \u{00B7} ")
    }

    /// The 1.1.0 audit (Phase 520, F6.1; RULEBOOK words N11 and N12): the ask says Home's approved line for the piece and
    /// its link, word for word (ios/mysizes/garments.js MY_GARMENT_WORDS): a one-piece, or a piece that needs her waist,
    /// "One-pieces are sized by your bust, waist and hips." with "Add your waist and hips"; underwear "Underwear is sized by
    /// your hips."; a swim bottom or a set "Swim bottoms are sized by your hips."; each with "Add your hips".
    var askLine: String {
        if garment == "one_piece" || (missing ?? []).contains("waist") { return ShopBarAskWords.onePiece }
        return garment == "underwear" ? ShopBarAskWords.underwear : ShopBarAskWords.swim
    }

    var askLink: String {
        garment == "one_piece" || (missing ?? []).contains("waist") ? ShopBarAskWords.addWaistHips : ShopBarAskWords.addHips
    }

    /// What VoiceOver reads, in the order the bar shows it, without the icons.
    var spoken: String {
        var parts: [String] = []
        if let size = sizeText {
            parts.append([captionText, size].compactMap { $0 }.joined(separator: ", ") + (yoursText.map { ", your \($0)" } ?? ""))
        }
        if let note = herNoteText { parts.append(note.trimmingCharacters(in: CharacterSet(charactersIn: "."))) }
        for text in [Self.present(badge), Self.present(reason) ?? Self.present(line), Self.present(stock)] {
            if let text, !parts.contains(text) { parts.append(text) }
        }
        return parts.joined(separator: ". ")
    }
}

/// Home's approved asks (RULEBOOK 512.11; the 1.1.0 audit's words N11 and N12), as ios/mysizes/garments.js has them.
enum ShopBarAskWords {
    static let swim = "Swim bottoms are sized by your hips."
    static let underwear = "Underwear is sized by your hips."
    static let onePiece = "One-pieces are sized by your bust, waist and hips."
    static let addHips = "Add your hips"
    static let addWaistHips = "Add your waist and hips"
}

/// Where the bar is.
enum ShopBarState: Equatable {
    /// The Shop home, or a page that is not a web page.
    case hidden
    /// Nothing saved yet: "Add your measurements to see your size".
    case measurements
    /// "Find my size": nothing read yet.
    case ready
    case reading
    /// Phase 502 (RULEBOOK 497.9): asked to read while the page is still loading: "Finding your size / Waiting for the
    /// page to finish loading."; the read's 30 seconds wait for the page.
    case waiting
    /// Phase 502: still loading 90 seconds after the load began: "This page is slow to load. / Tap to try again." (it reloads).
    case slow
    case answer(ShopBarReading)
    /// No product here: the card's own note.
    case note(String)
    /// The 1.1.0 audit (Phase 520, F6.1): a swim or underwear card asking for a measurement she hasn't saved. The bar says
    /// Home's ask, and a tap opens the card, where "Add your hips to size this" takes it.
    case ask(ShopBarReading)
    case failed
    /// Phase 415: read without a tap, a page that is not a bra listing: a quiet line.
    case elsewhere
}

/// Phase 415 (Dan's decision 5, 2026-10-10: "Find my size" impossible to
/// miss): a bold bar in the rose along the bottom of a page, a small bra in a
/// circle and clear words; once read, her size there, large, with the rating's
/// pill. On a page that is not a bra listing it steps back to a quiet line.
struct ShopSizeBar: View {
    @ObservedObject var model: ShopModel
    let regular: Bool
    @Environment(\.dynamicTypeSize) private var typeSize

    private var quiet: Bool { model.bar == .elsewhere }

    var body: some View {
        Button { model.barTapped() } label: {
            HStack(alignment: .center, spacing: 12) {
                symbol
                content
                    .frame(maxWidth: .infinity, alignment: .leading)
                trailing
            }
            .padding(.horizontal, 14)
            .padding(.vertical, quiet ? 8 : 11)
            .background(background)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(model.bar == .reading || model.bar == .waiting)
        .padding(.horizontal, regular ? 0 : 10)
        .padding(.top, regular ? 0 : 6)
        .padding(.bottom, regular ? 0 : 2)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
        .accessibilityHint(hint)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("shopSizeBar")
    }

    @ViewBuilder private var background: some View {
        if quiet {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(Theme.blush)
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.blushLine))
        } else {
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .fill(Theme.band)
                .shadow(color: Theme.iconRose.opacity(0.35), radius: 10, y: 3)
        }
    }

    /// The small bra, in a circle.
    private var symbol: some View {
        BraIcon(size: quiet ? 20 : 24, lineWidth: quiet ? 1.6 : 1.9)
            .foregroundStyle(quiet ? Theme.rose : Theme.cream)
            .frame(width: quiet ? 32 : 42, height: quiet ? 32 : 42)
            .background(Circle().fill(quiet ? Theme.panel : Theme.cream.opacity(0.18)))
    }

    /// Phase 464 (Dan's brief, item 2): the rating's pill beside the size at the usual text
    /// sizes; from the larger ones on, under it, on a line of its own, so it never wraps.
    private var pillBeside: Bool { typeSize <= .xLarge }

    @ViewBuilder private var content: some View {
        switch model.bar {
        case .hidden:
            EmptyView()
        case .measurements:
            ask("Add your measurements to see your size", "Your underbust and bust, once.")
        case .ready:
            // The 1.1.0 audit (F11.4): RULEBOOK 497.10's flag-on line.
            ask("Find my size", AppFlags.swimUnderwear ? "On this item, in the store's own labels." : "On this bra, in the store's own labels.")
        case .reading:
            HStack(spacing: 10) {
                ProgressView()
                    .tint(Theme.cream)
                Text("Finding your size")
                    .font(.headline)
                    .foregroundStyle(Theme.cream)
            }
        case .waiting:
            HStack(alignment: .center, spacing: 10) {
                ProgressView()
                    .tint(Theme.cream)
                VStack(alignment: .leading, spacing: 2) {
                    WholeWords("Finding your size")
                        .font(.headline)
                        .foregroundStyle(Theme.cream)
                    WholeWords("Waiting for the page to finish loading.")
                        .font(.footnote)
                        .foregroundStyle(Theme.cream.opacity(0.9))
                }
            }
        case .slow:
            ask("This page is slow to load.", "Tap to try again.")
        case .answer(let read):
            answer(read)
        case .note(let note):
            // Phase 464 (Dan's brief, item 2): never cut off (it was two lines at most).
            WholeWords(note)
                .font(.subheadline)
                .foregroundStyle(Theme.cream)
        case .ask(let read):
            ask(read.askLine, read.askLink + " \u{203A}")
        case .failed:
            ask("Your size couldn't be read here", "Tap to try again.")
        case .elsewhere:
            WholeWords(AppFlags.swimUnderwear ? "Open any bra, swimsuit or underwear to see your size here." : "Open any bra to see your size here.")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.plum)
        }
    }

    private func ask(_ title: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            WholeWords(title)
                .font(.title3.weight(.bold))
                .foregroundStyle(Theme.cream)
            WholeWords(detail)
                .font(.footnote)
                .foregroundStyle(Theme.cream.opacity(0.9))
        }
    }

    private func answer(_ read: ShopBarReading) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 6))
        // Phase 415: the caption on a small line of its own, then the size, large, on one
        // line (the mock-ups' iPhone 17e broke "Recommended size:" over three lines and
        // hyphenated "32D-DD").
        return VStack(alignment: .leading, spacing: 2) {
            if read.sizeText != nil, let caption = read.captionText {
                // Phase 464 (item 2): whole, between words where it needs a second line (it could be cut off).
                WholeWords(caption)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Theme.cream.opacity(0.9))
            }
            layout {
                if let size = read.sizeMainText {
                    Text(size)
                        .font(.title2.weight(.bold))
                        .foregroundStyle(read.struck == true ? Theme.cream.opacity(0.75) : Theme.cream)
                        .strikethrough(read.struck == true)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .layoutPriority(1)
                    if let yours = read.yoursText {
                        Text("(your \(yours))")
                            .font(.subheadline)
                            .foregroundStyle(Theme.cream.opacity(0.9))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                } else {
                    WholeWords(read.title)
                        .font(.headline)
                        .foregroundStyle(Theme.cream)
                }
            }
            if let fit = read.fitText {
                Text(fit)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(read.struck == true ? Theme.cream.opacity(0.75) : Theme.cream)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            // Phase 464 (item 2): the pill under the size where it can't sit beside it, never wrapped.
            if let badge = read.badgeText, !pillBeside {
                MySizesBadge(text: badge, tone: read.tone ?? "uncertain", onBand: true)
                    .padding(.vertical, 2)
            }
            // Phase 464 (Dan's brief, item 2): never cut off (they were two lines at most below the
            // accessibility sizes), and never broken inside a word.
            if let note = read.herNoteText {
                WholeWords(note)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.cream)
            }
            if !read.detail.isEmpty {
                WholeWords(read.detail)
                    .font(.footnote)
                    .foregroundStyle(Theme.cream.opacity(0.92))
            }
        }
    }

    @ViewBuilder private var trailing: some View {
        switch model.bar {
        case .answer(let read):
            HStack(spacing: 8) {
                if let badge = read.badgeText, pillBeside {
                    MySizesBadge(text: badge, tone: read.tone ?? "uncertain", onBand: true)
                }
                chevron
            }
        case .note, .ask:
            chevron
        default:
            EmptyView()
        }
    }

    private var chevron: some View {
        Image(systemName: "chevron.up")
            .font(.footnote.weight(.bold))
            .foregroundStyle(Theme.cream)
            .accessibilityHidden(true)
    }

    private var spoken: String {
        switch model.bar {
        case .hidden: return ""
        case .measurements: return "Add your measurements to see your size"
        case .ready: return "Find my size"
        case .reading: return "Finding your size"
        case .waiting: return "Finding your size. Waiting for the page to finish loading."
        case .slow: return "This page is slow to load. Tap to try again."
        case .answer(let read): return read.spoken
        case .note(let note): return note
        case .ask(let read): return "\(read.askLine) \(read.askLink)."
        case .failed: return "Your size couldn't be read here. Tap to try again."
        case .elsewhere: return AppFlags.swimUnderwear ? "Open any bra, swimsuit or underwear to see your size here." : "Open any bra to see your size here."
        }
    }

    private var hint: String {
        switch model.bar {
        case .measurements: return "Asks for your underbust and bust, then shows your size on this listing."
        case .ready, .failed, .elsewhere, .slow: return "Reads this page and shows your size."
        case .answer, .note, .ask: return "Shows the full card."
        default: return ""
        }
    }
}
