// Phase 464 (Dan's brief, app polish for 1.0.6, from his check of build 100 on a mini
// iPhone and a large one, light and dark, 2026-10-25): the layout pieces the app's
// screens share.
//
// - WholeWords: text that wraps only between words. At larger text iOS broke a word
//   too long for its line with a hyphen ("Update measure-ments"); here a line ends only
//   at a space, and a word too wide for a whole line on its own is drawn a little
//   smaller to fit, never hyphenated, broken or cut off (item 2).
// - WideButtonLabel: Home's and My sizes' buttons, full width and equal, the icon beside
//   the label on one line, the label wrapping between words inside the same width where
//   one line can't hold it (item 3; Home's look is the model).
// - scrollEdgeBar(): the system's bar material behind the status bar once a screen's
//   content scrolls under it, as iOS's own apps do (item 4).
// - EdgeFadeMask: the soft fade at a sideways row's edges (item 8).

import SwiftUI

/// Text that wraps only between words: never hyphenated, never broken inside a word,
/// never cut off. Each word is drawn whole; a word wider than a whole line is drawn smaller
/// until it fits, on its own line (an address like support@measuredsize.com at the largest
/// accessibility size can need a quarter of its size, about the default size). The font, colour and
/// underline come from the environment, as for Text. VoiceOver reads it as one text.
struct WholeWords: View {
    let text: String
    var alignment: HorizontalAlignment = .leading

    init(_ text: String, alignment: HorizontalAlignment = .leading) {
        self.text = text
        self.alignment = alignment
    }

    var body: some View {
        WordFlow(alignment: alignment) {
            ForEach(Array(WholeWords.words(text).enumerated()), id: \.offset) { _, word in
                // Phase 465 (the 1.0.6 release build's run 103): each word hidden from accessibility, so the text is
                // one element with its label and nothing more. Without this, XCTest's tree kept every word as an
                // element of its own beneath the text ("Remind", "me", "to", ...). Run 104 showed this was not what
                // made a check for something gone take seconds (one still took 9.2 s; the UI tests now count instead);
                // kept because the tree is truer to what VoiceOver reads, and run 104 passed every test it touches.
                Text(word)
                    .lineLimit(1)
                    .minimumScaleFactor(0.25)
                    .accessibilityHidden(true)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text)
        .accessibilityAddTraits(.isStaticText)
    }

    /// The words, split at spaces and line breaks only: a hyphen, a slash or an apostrophe
    /// stays inside its word ("letter-sized", "D/DD", "Victoria's").
    static func words(_ text: String) -> [String] {
        text.split(whereSeparator: { $0 == " " || $0 == "\n" }).map(String.init)
    }
}

/// WholeWords' layout: its words in lines, as many on a line as fit, a space apart.
struct WordFlow: Layout {
    var alignment: HorizontalAlignment = .leading

    private struct Line {
        var indices: [Int] = []
        var sizes: [CGSize] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let lines = arrange(proposal.width, subviews).lines
        return CGSize(width: lines.map(\.width).max() ?? 0, height: lines.map(\.height).reduce(0, +))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let arranged = arrange(bounds.width, subviews)
        var y = bounds.minY
        for line in arranged.lines {
            var x = bounds.minX
            if alignment == .center {
                x += max(0, (bounds.width - line.width) / 2)
            } else if alignment == .trailing {
                x += max(0, bounds.width - line.width)
            }
            for (n, index) in line.indices.enumerated() {
                let size = line.sizes[n]
                // Each word on the line's foot, so a word drawn smaller sits on the same line.
                subviews[index].place(at: CGPoint(x: x, y: y + line.height - size.height), anchor: .topLeading, proposal: ProposedViewSize(size))
                x += size.width + arranged.space
            }
            y += line.height
        }
    }

    /// The words in lines no wider than `width` (one line where no width is given).
    private func arrange(_ width: CGFloat?, _ subviews: Subviews) -> (lines: [Line], space: CGFloat) {
        let ideal = subviews.map { $0.sizeThatFits(.unspecified) }
        // A space about a quarter of the line's height, as in the system font.
        let space = (ideal.first?.height ?? 0) * 0.25
        let limit = width ?? .infinity
        var lines: [Line] = []
        var line = Line()
        for (index, wanted) in ideal.enumerated() {
            var size = wanted
            if size.width > limit {
                // Too wide for a whole line: the word, smaller, on a line of its own.
                size = subviews[index].sizeThatFits(ProposedViewSize(width: limit, height: nil))
                size.width = min(size.width, limit)
            }
            let after = line.indices.isEmpty ? size.width : line.width + space + size.width
            // Half a point to spare, so a width that is the line's own never wraps it.
            if !line.indices.isEmpty && after > limit + 0.5 {
                lines.append(line)
                line = Line()
            }
            line.width = line.indices.isEmpty ? size.width : line.width + space + size.width
            line.height = max(line.height, size.height)
            line.indices.append(index)
            line.sizes.append(size)
        }
        if !line.indices.isEmpty { lines.append(line) }
        return (lines, space)
    }
}

/// Phase 464 (Dan's brief, item 3): a button on Home's size card or at the top of My sizes:
/// the full width, the same height as its neighbours at the same text size, its icon beside
/// its label, the label on one line where it fits and wrapping between words inside the same
/// width where it doesn't. Cream on the rose band (Home), the rose on the page (My sizes).
struct WideButtonLabel: View {
    let title: String
    let symbol: String
    var onBand = false

    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            Image(systemName: symbol)
                .accessibilityHidden(true)
            WholeWords(title, alignment: .center)
        }
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(onBand ? Theme.cream : Theme.rose)
        .padding(.horizontal, 14)
        .padding(.vertical, 11)
        .frame(maxWidth: .infinity, minHeight: 46)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(onBand ? Theme.cream.opacity(0.18) : Theme.rose.opacity(0.1)))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(onBand ? Theme.cream.opacity(0.7) : Theme.rose.opacity(0.55)))
        .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// Phase 464 (Dan's brief, item 4: on a mini iPhone, scrolled, Home's logo and content slid
/// under the status bar with nothing behind it): once the content passes under the status
/// bar, the system's bar material behind it, in light and dark, as iOS's own apps do. At
/// rest, nothing. Applied to a ScrollView.
struct ScrollEdgeBar: ViewModifier {
    @State private var scrolled = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .onScrollGeometryChange(for: Bool.self) { geometry in
                geometry.contentOffset.y + geometry.contentInsets.top > 1
            } action: { _, now in
                scrolled = now
            }
            // A line of no height at the top of the safe area; its background reaches up
            // behind the status bar (a ShapeStyle background ignores the safe area).
            .safeAreaInset(edge: .top, spacing: 0) {
                Color.clear
                    .frame(height: 0)
                    .background(.bar)
                    .opacity(scrolled ? 1 : 0)
                    .animation(reduceMotion ? nil : .easeInOut(duration: 0.15), value: scrolled)
                    .accessibilityHidden(true)
            }
    }
}

extension View {
    /// Phase 464: the bar material behind the status bar once the content scrolls under it.
    func scrollEdgeBar() -> some View {
        modifier(ScrollEdgeBar())
    }
}

/// Phase 464 (Dan's brief, item 8): a mask that fades a sideways row's trailing edge while
/// more of it is off to the side, and its leading edge once it has scrolled, so the next
/// chip is seen cut off by the fade rather than by the edge. Black is shown, clear hidden,
/// so it works the same in light and dark.
struct EdgeFadeMask: View {
    let leading: Bool
    let trailing: Bool
    var width: CGFloat = 28

    var body: some View {
        HStack(spacing: 0) {
            LinearGradient(colors: [Color.black.opacity(0), Color.black], startPoint: .leading, endPoint: .trailing)
                .frame(width: leading ? width : 0)
            Rectangle().fill(Color.black)
            LinearGradient(colors: [Color.black, Color.black.opacity(0)], startPoint: .leading, endPoint: .trailing)
                .frame(width: trailing ? width : 0)
        }
    }
}

/// Phase 464: the widths a sideways row reports (its visible width and its content's), by name.
struct RowWidths: PreferenceKey {
    static let defaultValue: [String: CGFloat] = [:]

    static func reduce(value: inout [String: CGFloat], nextValue: () -> [String: CGFloat]) {
        value.merge(nextValue()) { _, new in new }
    }
}
