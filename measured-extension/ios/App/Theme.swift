// Phase 398: the site's look (release/site.js's colour tokens and the popup's
// own, popup.css): the rose, the cream page, warm ink, Georgia for headings.
//
// Phase 415 (Dan's decision 4, 2026-10-10: brand colour across the whole app,
// mostly on Shop, in light and dark): the rose's family, drawn from the same
// tokens. Blush for soft panels, plum for depth, the rose band (a gentle
// gradient from the icon's rose) for the few places that should stand out
// (Home's size, the Find my size bar, the welcome), and a small palette for
// the stores' initials. The bra symbol and the store initials are drawn here.

import SwiftUI
import UIKit

enum Theme {
    static let rose = Color(light: 0xA8556D, dark: 0xE29AAB)
    static let ink = Color(light: 0x2B2420, dark: 0xF3ECE8)
    static let soft = Color(light: 0x57493F, dark: 0xD9CCC5)
    static let muted = Color(light: 0x8A7B72, dark: 0xB3A69E)
    static let line = Color(light: 0xE6D8D0, dark: 0x4A3E39)
    static let page = Color(light: 0xFFFDFB, dark: 0x1E1917)
    static let panel = Color(light: 0xFFFFFF, dark: 0x29221F)
    /// The rose the icon is drawn in, in both modes, and the cream on it.
    static let iconRose = Color(light: 0xA8556D, dark: 0xA8556D)
    static let cream = Color(light: 0xFFFDFB, dark: 0xFFFDFB)

    // Phase 415: the rose's family.
    /// A soft rose-tinted panel (the hints, Home's stores, the Shop home's header).
    static let blush = Color(light: 0xF8E8EC, dark: 0x3A272C)
    /// Its edge.
    static let blushLine = Color(light: 0xEDCFD7, dark: 0x5A3A42)
    /// The deep end of the rose band, and headings on blush.
    static let plum = Color(light: 0x7E3A55, dark: 0xF0BFCD)
    /// Phase 470: the guide's pictures, the same colors as the card's (popup.css, --guide-*): no skin tone.
    static let guideForm = Color(light: 0xC98497, dark: 0xC98497)
    static let guideForm2 = Color(light: 0x7E3A55, dark: 0xF0BFCD)
    /// The rose band: the icon's rose into a deeper plum, the same in both
    /// modes (cream on it reads in both), for what should stand out.
    ///
    /// Phase 502 (RULEBOOK 497.8, Dan's round 3): the lighter end moves from #B25E77, where white small text is 4.35:1, short
    /// of WCAG AA, to #AC5972 (4.68:1); everywhere the band is used. The darker end and the dark mode's are unchanged.
    static let band = LinearGradient(colors: [Color(light: 0xAC5972, dark: 0x9E4E66), Color(light: 0x8C4160, dark: 0x7A3550)],
                                     startPoint: .topLeading, endPoint: .bottomTrailing)

    // Phase 502 (RULEBOOK 497.8, option B, approved in round 3): Home's and the Shop home's colors. Neutral cards and
    // tiles (white and warm gray, a clear border, a light shadow in light mode); rose for her size, the one primary
    // action ("Shop online" on Home, the band on Shop), the selected tab and the links; each job card's icon its own
    // color. The values are audits/ux-plan-mockup.js's option B, where every pair was measured (ios/ios.test.js
    // measures them again here). Other screens keep the colors above.
    /// The page under Home and the Shop home.
    static let pageB = Color(light: 0xFAF8F6, dark: 0x1C1918)
    /// A card or tile.
    static let cardB = Color(light: 0xFFFFFF, dark: 0x282321)
    /// The warm gray of a second kind of card (the shelf's recent line, the A to Z rows' band).
    static let grayB = Color(light: 0xF6F3F1, dark: 0x322C29)
    /// A card's clear border.
    static let lineB = Color(light: 0xE2DAD4, dark: 0x4A413D)
    /// Body text on these.
    static let inkB = Color(light: 0x2B2420, dark: 0xF3ECE8)
    /// Second lines.
    static let softB = Color(light: 0x5A4D44, dark: 0xD4C8C1)
    /// Her size, large, and the links: the rose.
    static let sizeB = Color(light: 0xA8556D, dark: 0xE29AAB)
    /// The primary card's fill ("Shop online"), the same rose in both modes, with cream words.
    static let primaryB = Color(light: 0xA8556D, dark: 0xA8556D)
    /// The scanner's icon, blue; her size at each brand's, amber; the favorite's star.
    static let scanTint = Color(light: 0x1D6A85, dark: 0x7CC6DE)
    static let brandTint = Color(light: 0x8A5A00, dark: 0xE9B55C)
    static let starB = Color(light: 0x9A6300, dark: 0xE9B55C)
    /// The welcome's page: cream into blush.
    static let welcomeWash = LinearGradient(colors: [Color(light: 0xFFFDFB, dark: 0x1E1917), Color(light: 0xF6E2E7, dark: 0x33212A)],
                                            startPoint: .top, endPoint: .bottom)

    /// The stores' initials: the rose's family and two warm neutrals, light
    /// enough in light mode and deep enough in dark for ink or cream on them.
    ///
    /// Phase 464 (Dan's brief, item 7: "some circles' letters are hard to read"): every
    /// letter against its fill passed WCAG AA (4.5:1) in both modes already, the lightest
    /// 5.08:1 (light mode, the fifth); the light mode letters are deepened, in their own
    /// colour family, to at least 7:1, as dark mode's (8.06:1 and up) already were
    /// (ios/ios.test.js reads these values and checks every ratio).
    static let monogram: [(fill: Color, text: Color)] = [
        (Color(light: 0xF3D7DE, dark: 0x5A2E3D), Color(light: 0x6B3148, dark: 0xF6D3DC)),
        (Color(light: 0xEADCF0, dark: 0x45324F), Color(light: 0x5A386A, dark: 0xE5D2EE)),
        (Color(light: 0xF6E3D3, dark: 0x51392A), Color(light: 0x663F23, dark: 0xF3DCC7)),
        (Color(light: 0xE2ECE4, dark: 0x2F4436), Color(light: 0x2E523A, dark: 0xD3E8D9)),
        (Color(light: 0xF0E0E6, dark: 0x4B3038), Color(light: 0x693947, dark: 0xF2D0DA)),
    ]

    static func heading(_ size: CGFloat) -> Font {
        .custom("Georgia-Bold", size: size, relativeTo: .title)
    }
}

/// Phase 502 (option B): a card or tile on Home and the Shop home: its fill, a clear border, and in light mode a light
/// shadow (the mock-up's 0 1px 3px at a tenth of the ink); none in dark.
struct CardB: ViewModifier {
    var fill: Color = Theme.cardB
    var radius: CGFloat = 16
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .fill(fill)
                    .shadow(color: scheme == .dark ? Color.clear : Color.black.opacity(0.10), radius: 1.5, x: 0, y: 1)
            )
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).stroke(Theme.lineB))
    }
}

extension View {
    /// Phase 502: Home's and the Shop home's card look (option B).
    func cardB(fill: Color = Theme.cardB, radius: CGFloat = 16) -> some View {
        modifier(CardB(fill: fill, radius: radius))
    }
}

/// Phase 401: the app runs on iPhone and iPad. Where it names the device she
/// holds ("stays on this iPad") or draws its screens, it says which.
@MainActor
enum Device {
    static var isPad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    static var name: String { isPad ? "iPad" : "iPhone" }
}

extension Color {
    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: 1
            )
        })
    }
}

/// The site's header: the icon's M over its tape, and the name in Georgia.
struct BrandMark: View {
    var size: CGFloat = 40

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.22, style: .continuous)
            .fill(Theme.iconRose)
            .frame(width: size, height: size)
            .overlay {
                VStack(spacing: size * 0.04) {
                    Text("M")
                        .font(.custom("Georgia-Bold", fixedSize: size * 0.6))
                        .foregroundStyle(Theme.cream)
                    RoundedRectangle(cornerRadius: size * 0.03)
                        .fill(Theme.cream)
                        .frame(width: size * 0.66, height: size * 0.14)
                }
                .offset(y: size * 0.02)
            }
            .accessibilityHidden(true)
    }
}

/// Phase 415: a small bra, as a line drawing (there is no such symbol in iOS):
/// two soft cups, the band under them and the straps. Drawn in a 24 x 24 box.
struct BraGlyph: Shape {
    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height) / 24
        let dx = rect.midX - 12 * s
        let dy = rect.midY - 12 * s
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: dx + x * s, y: dy + y * s) }
        var path = Path()
        // Straps.
        path.move(to: p(5.2, 4.5)); path.addLine(to: p(4.6, 11.2))
        path.move(to: p(18.8, 4.5)); path.addLine(to: p(19.4, 11.2))
        // The cups, meeting at the centre.
        path.move(to: p(2.6, 15.8))
        path.addCurve(to: p(12, 13.6), control1: p(3.4, 9.6), control2: p(9.6, 8.6))
        path.addCurve(to: p(21.4, 15.8), control1: p(14.4, 8.6), control2: p(20.6, 9.6))
        // The band.
        path.move(to: p(2.6, 15.8))
        path.addCurve(to: p(12, 18.4), control1: p(5.6, 17.6), control2: p(9, 18.4))
        path.addCurve(to: p(21.4, 15.8), control1: p(15, 18.4), control2: p(18.4, 17.6))
        path.move(to: p(12, 13.6)); path.addLine(to: p(12, 18.4))
        return path
    }
}

/// The bra symbol, stroked, at a size that follows the text.
struct BraIcon: View {
    var size: CGFloat = 22
    var lineWidth: CGFloat = 1.8

    var body: some View {
        BraGlyph()
            .stroke(style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round))
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// Phase 415: a store's initials in a soft circle, coloured from the rose's
/// family by its place in the list, so the list reads as stores, not a wall.
///
/// Phase 464 (Dan's brief, item 6: Victoria's Secret was "VS" on Home and "V" on the Shop
/// tab, whose favorites drew the first letter on a cream circle): one monogram for a store
/// everywhere, Home's rule, the same shape, size and colours on Home and in every section of
/// the Shop tab (its favorites too).
struct StoreMonogram: View {
    let name: String
    let index: Int
    var size: CGFloat = StoreMonogram.standard

    /// The one size, on Home and the Shop tab.
    static let standard: CGFloat = 32

    /// Home's rule: the first letters of the name's first two words where the name is longer
    /// than nine letters and has two words ("Victoria's Secret" VS, "Lane Bryant" LB), else its
    /// first letter ("Old Navy" O, "Target" T). Where a name calls for something else: a
    /// lowercase joining word is passed over ("Kiki de Montparnasse" KM, not KD).
    static func initials(_ name: String) -> String {
        let words = name.split(whereSeparator: { $0 == " " || $0 == "&" })
            .filter { $0.first?.isLetter == true && $0.first?.isUppercase == true }
        if words.count >= 2, name.count > 9 { return String(words[0].prefix(1) + words[1].prefix(1)).uppercased() }
        return String(name.prefix(1)).uppercased()
    }

    var body: some View {
        let colours = Theme.monogram[abs(index) % Theme.monogram.count]
        let initials = StoreMonogram.initials(name)
        Circle()
            .fill(colours.fill)
            .frame(width: size, height: size)
            .overlay {
                Text(initials)
                    .font(.custom("Georgia-Bold", fixedSize: size * (initials.count > 1 ? 0.38 : 0.46)))
                    .foregroundStyle(colours.text)
            }
            .accessibilityHidden(true)
    }
}

/// Phase 415 (Dan's decision 8): the measuring drawing. A simple line drawing
/// of a natural woman's torso, front on, with soft hourglass curves (the neck,
/// the shoulders and the tops of the arms, the bust's soft undersides, the
/// waist, the hips), and a level loop of tape where it goes: under the bust for
/// the underbust, around its fullest part for the bust. The same drawing as
/// the extension's "How do I measure?" (popup.html's .measureFigure, an 80 x 80
/// drawing) and the site's calculator, in the app's colours.
///
/// Phase 513 (SU-10; Dan, 2026-11-17): waist and hips, the same drawing with the tape at the natural waist, the
/// narrowest point (the torso's narrowest, y 56), and at the fullest part of the hips (y 75), each the same distance
/// outside the body as the underbust's tape. popup.js drawOptionalMeasureSteps() draws the popup's from the same numbers.
struct MeasureFigure: View {
    enum Tape { case underbust, bust, waist, hips }
    let tape: Tape
    /// The line's weight at 64 points; it scales with the drawing.
    var weight: CGFloat = 1

    static let torso = "M34 3 C34 8 31.5 10.5 25 11.5 C18.5 12.5 15 15.5 14.2 21.5 L13.6 27 M46 3 C46 8 48.5 10.5 55 11.5 C61.5 12.5 65 15.5 65.8 21.5 L66.4 27 M17.6 23.5 C16.4 32 16.8 39.5 19.6 47 C22.4 54.5 22.2 59.5 18.8 66.5 C16.4 71.5 15.8 75.5 16.2 79 M62.4 23.5 C63.6 32 63.2 39.5 60.4 47 C57.6 54.5 57.8 59.5 61.2 66.5 C63.6 71.5 64.2 75.5 63.8 79"
    static let bustLine = "M20.5 32 C21 39.5 25 43 30 43 C33.6 43 36.2 41.4 37.6 39.2 M59.5 32 C59 39.5 55 43 50 43 C46.4 43 43.8 41.4 42.4 39.2 M40 61 L40 62.6"

    var body: some View {
        Canvas { context, size in
            let scale = min(size.width, size.height) / 80
            let line = Theme.muted
            context.stroke(Self.path(Self.torso, scale), with: .color(line), style: StrokeStyle(lineWidth: 1.6 * scale * weight, lineCap: .round, lineJoin: .round))
            context.stroke(Self.path(Self.bustLine, scale), with: .color(line), style: StrokeStyle(lineWidth: 1.4 * scale * weight, lineCap: .round, lineJoin: .round))
            let (y, half) = Self.tapeLine(tape)
            // The tape's back, behind her (dashed, the upper half of the loop), and its front (the lower half).
            context.stroke(Self.halfLoop(y: y, half: half, front: false, scale), with: .color(Theme.rose),
                           style: StrokeStyle(lineWidth: 1.3 * scale, lineCap: .round, dash: [2.5 * scale, 2.5 * scale]))
            context.stroke(Self.halfLoop(y: y, half: half, front: true, scale), with: .color(Theme.rose),
                           style: StrokeStyle(lineWidth: 3 * scale, lineCap: .round))
        }
        .accessibilityHidden(true)
    }

    /// Where the tape goes: its height on the 80-point drawing, and half its width.
    static func tapeLine(_ tape: Tape) -> (CGFloat, CGFloat) {
        switch tape {
        case .bust: return (37.5, 24.6)
        case .underbust: return (46.5, 21.6)
        case .waist: return (56, 19.5)
        case .hips: return (75, 25)
        }
    }

    /// The drawing for an optional measurement of the declared list, by its key; nil for one with none.
    static func tape(forKey key: String) -> Tape? {
        switch key {
        case "waist": return .waist
        case "hips": return .hips
        default: return nil
        }
    }

    /// Half of a level loop of tape, 3.2 deep, centred on the body: the front
    /// (the lower half, nearer to us) or the back, as two quarter curves.
    static func halfLoop(y: CGFloat, half: CGFloat, front: Bool, _ scale: CGFloat) -> Path {
        let k: CGFloat = 0.5523
        let depth: CGFloat = front ? 3.2 : -3.2
        func p(_ x: CGFloat, _ yy: CGFloat) -> CGPoint { CGPoint(x: x * scale, y: yy * scale) }
        var path = Path()
        path.move(to: p(40 - half, y))
        path.addCurve(to: p(40, y + depth), control1: p(40 - half, y + depth * k), control2: p(40 - half * k, y + depth))
        path.addCurve(to: p(40 + half, y), control1: p(40 + half * k, y + depth), control2: p(40 + half, y + depth * k))
        return path
    }

    /// The SVG path's moves, lines and cubic curves, at the drawing's scale.
    static func path(_ d: String, _ scale: CGFloat) -> Path {
        var path = Path()
        var numbers: [CGFloat] = []
        var command: Character = "M"
        func flush() {
            switch command {
            case "M": if numbers.count >= 2 { path.move(to: CGPoint(x: numbers[0] * scale, y: numbers[1] * scale)) }
            case "L": if numbers.count >= 2 { path.addLine(to: CGPoint(x: numbers[0] * scale, y: numbers[1] * scale)) }
            case "C":
                var at = 0
                while at + 5 < numbers.count {
                    let n = numbers[at..<(at + 6)].map { $0 * scale }
                    path.addCurve(to: CGPoint(x: n[4], y: n[5]), control1: CGPoint(x: n[0], y: n[1]), control2: CGPoint(x: n[2], y: n[3]))
                    at += 6
                }
            default: break
            }
            numbers = []
        }
        // A command letter may be written against its first number ("C34"): each is a token of its own.
        var number = ""
        func endNumber() {
            if let value = Double(number) { numbers.append(CGFloat(value)) }
            number = ""
        }
        for character in d {
            if character.isLetter {
                endNumber()
                flush()
                command = character
            } else if character == " " || character == "," {
                endNumber()
            } else {
                number.append(character)
            }
        }
        endNumber()
        flush()
        return path
    }
}
