// Phase 523 (UX-7, Shop option 1; Dan's pick of 2026-11-27, docs/archive/ANSWERS_523_SHOP_PICK.md; RULEBOOK 523.15 and
// 523.16): Shop, more than walls of the same white text. Line drawings of the three garments, lit on a store's row where
// the store list's own record says Measured Size reads that garment there (stores.json `categories`) and dimmed where
// not; a colored icon for each kind of store (its type, the Browse tile it belongs to), whose color tints the store's
// letter tile; My sizes in the same design. No logos, no wordmarks, no brand colors: one calm color a store type, the
// app's own, light and dark. The drawings are audits/ux7-shop-mockup.js's, on a 24-point grid with rounded strokes.
// Shown with the swimUnderwear flag on (as everything new in 1.1.0's Shop and My sizes); off, Shop is as before.

import SwiftUI

/// A drawing on a 24-point grid, scaled to its frame.
struct ShopIconShape: Shape {
    let name: String

    func path(in rect: CGRect) -> Path {
        var p = Path()
        func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }
        func line(_ points: [(CGFloat, CGFloat)]) {
            guard let first = points.first else { return }
            p.move(to: pt(first.0, first.1))
            for point in points.dropFirst() { p.addLine(to: pt(point.0, point.1)) }
        }
        func circle(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat) { p.addEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)) }
        switch name {
        case "bras":
            line([(5, 3.5), (7, 9)])
            line([(19, 3.5), (17, 9)])
            p.move(to: pt(3, 10.5))
            p.addCurve(to: pt(7.8, 17), control1: pt(3, 14.5), control2: pt(5, 17))
            p.addCurve(to: pt(12, 12.8), control1: pt(10.1, 17), control2: pt(11.4, 15.2))
            p.addCurve(to: pt(16.2, 17), control1: pt(12.6, 15.2), control2: pt(13.9, 17))
            p.addCurve(to: pt(21, 10.5), control1: pt(19, 17), control2: pt(21, 14.5))
            p.move(to: pt(3, 10.5))
            p.addCurve(to: pt(12, 12.8), control1: pt(6.3, 8.3), control2: pt(9.9, 8.9))
            p.addCurve(to: pt(21, 10.5), control1: pt(14.1, 8.9), control2: pt(17.7, 8.3))
            line([(3, 19.5), (21, 19.5)])
        case "swim":
            p.move(to: pt(8.5, 3))
            p.addLine(to: pt(8.5, 7.2))
            p.addCurve(to: pt(6.2, 13.8), control1: pt(8.5, 9.5), control2: pt(6.2, 10.8))
            p.addLine(to: pt(6.2, 21))
            p.addLine(to: pt(17.8, 21))
            p.addLine(to: pt(17.8, 13.8))
            p.addCurve(to: pt(15.5, 7.2), control1: pt(17.8, 10.8), control2: pt(15.5, 9.5))
            p.addLine(to: pt(15.5, 3))
            p.move(to: pt(8.5, 7.6))
            p.addCurve(to: pt(15.5, 7.6), control1: pt(10.1, 9.2), control2: pt(13.9, 9.2))
        case "underwear":
            line([(3, 5.5), (21, 5.5), (21, 8.5), (3, 8.5)])
            p.closeSubpath()
            p.move(to: pt(3, 8.5))
            p.addCurve(to: pt(10.2, 18), control1: pt(7, 9.4), control2: pt(9.6, 12.5))
            p.addLine(to: pt(13.8, 18))
            p.addCurve(to: pt(21, 8.5), control1: pt(14.4, 12.5), control2: pt(17, 9.4))
        case "big":
            line([(3, 4), (5.4, 4), (7.6, 14.4), (17.8, 14.4), (20, 7), (6.4, 7)])
            circle(9, 19, 1.4)
            circle(17, 19, 1.4)
        case "department":
            line([(4, 21), (4, 8.5), (12, 4), (20, 8.5), (20, 21)])
            line([(9.5, 21), (9.5, 16), (14.5, 16), (14.5, 21)])
            line([(8, 11), (10, 11)])
            line([(14, 11), (16, 11)])
        case "offPrice":
            line([(3.5, 12.6), (11.4, 4.7)])
            p.addCurve(to: pt(12.8, 4.1), control1: pt(11.8, 4.3), control2: pt(12.3, 4.1))
            p.addLine(to: pt(18.9, 4.1))
            p.addCurve(to: pt(20, 5.2), control1: pt(19.5, 4.1), control2: pt(20, 4.6))
            p.addLine(to: pt(20, 11.3))
            p.addCurve(to: pt(19.4, 12.7), control1: pt(20, 11.8), control2: pt(19.8, 12.3))
            p.addLine(to: pt(11.5, 20.6))
            p.addCurve(to: pt(9.3, 20.6), control1: pt(10.9, 21.2), control2: pt(9.9, 21.2))
            p.addLine(to: pt(3.5, 14.8))
            p.addCurve(to: pt(3.5, 12.6), control1: pt(2.9, 14.2), control2: pt(2.9, 13.2))
            circle(16, 8, 1.4)
        case "plus":
            circle(12, 12, 8.5)
            line([(12, 8), (12, 16)])
            line([(8, 12), (16, 12)])
        case "sports":
            line([(13, 3), (5.5, 13.2), (11.1, 13.2), (10.5, 21), (18.5, 10.4), (12.8, 10.4)])
            p.closeSubpath()
        case "nursing":
            p.move(to: pt(12, 20))
            p.addCurve(to: pt(4.5, 10), control1: pt(12, 20), control2: pt(4.5, 15.6))
            p.addCurve(to: pt(12, 7.4), control1: pt(4.5, 6.4), control2: pt(9.6, 4.6))
            p.addCurve(to: pt(19.5, 10), control1: pt(14.4, 4.6), control2: pt(19.5, 6.4))
            p.addCurve(to: pt(12, 20), control1: pt(19.5, 15.6), control2: pt(12, 20))
        case "brands":
            line([(4, 10), (4, 20), (20, 20), (20, 10)])
            line([(3, 10), (5, 4), (19, 4), (21, 10)])
            p.closeSubpath()
            line([(10, 20), (10, 15.5), (14, 15.5), (14, 20)])
        default: // "more": a shop of many brands
            for (x, y) in [(4.0, 4.0), (13.5, 4.0), (4.0, 13.5), (13.5, 13.5)] {
                p.addRoundedRect(in: CGRect(x: x, y: y, width: 6.5, height: 6.5), cornerSize: CGSize(width: 1.5, height: 1.5))
            }
        }
        return p.applying(CGAffineTransform(translationX: rect.minX, y: rect.minY).scaledBy(x: rect.width / 24, y: rect.height / 24))
    }
}

/// A garment's drawing ("bras", "swim", "underwear"), lit or dimmed. Hidden from VoiceOver: ShopGarmentIcons speaks for it.
struct ShopGarmentIcon: View {
    let garment: String
    var lit = true
    var size: CGFloat = 20
    var color: Color = Theme.inkB

    var body: some View {
        ShopIconShape(name: garment)
            .stroke(lit ? color : Theme.softB, style: StrokeStyle(lineWidth: 1.8 * size / 24, lineCap: .round, lineJoin: .round))
            .opacity(lit ? 1 : 0.32)
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// A store's garments: which are lit (`store.categories`, the store list's own record) and what VoiceOver hears, "Bras,
/// swim and underwear sized here" (Dan's words, 2026-11-27, RULEBOOK S7: src/storeDirectory.js storeDirectoryGarments(),
/// ios/ux7Shop523.test.js). A plain enum: the directory's probe reads it too.
enum ShopGarmentWords {
    static let garments = ["bras", "swim", "underwear"]
    static let words = ["Bras", "swim", "underwear"]
    static let sizedHere = "sized here"

    /// The lit garments' words: "Bras, swim and underwear sized here", or only those lit.
    static func label(_ store: ShopStore) -> String {
        let lit = zip(garments, words).filter { (store.categories ?? []).contains($0.0) }.enumerated().map { index, pair in
            index == 0 ? pair.1.prefix(1).uppercased() + pair.1.dropFirst() : pair.1.lowercased()
        }
        guard !lit.isEmpty else { return "" }
        return "\(ShopDirectory.listWords(lit)) \(sizedHere)"
    }
}

/// A store's three garment icons, each lit where the store list's own record says Measured Size reads it there, dimmed
/// where not; one element for VoiceOver, the lit ones' words.
struct ShopGarmentIcons: View {
    let store: ShopStore
    var size: CGFloat = 18

    var body: some View {
        HStack(spacing: 4) {
            ForEach(ShopGarmentWords.garments, id: \.self) { garment in
                ShopGarmentIcon(garment: garment, lit: (store.categories ?? []).contains(garment), size: size)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(ShopGarmentWords.label(store))
        .accessibilityIdentifier("shopGarments-\(store.id)")
    }
}

/// The kinds of store (a Browse tile each): the icon and the color, one calm hue a type, light and dark, never a brand's.
enum ShopStoreType {
    static func color(_ type: String?) -> Color {
        switch type {
        case "big": return Color(light: 0x4F6B80, dark: 0x9FB8CC)
        case "department": return Color(light: 0x2F5FA8, dark: 0x86AEEA)
        case "offPrice": return Color(light: 0x8A5A00, dark: 0xE9B55C)
        case "plus": return Color(light: 0x6B4BA8, dark: 0xC6A9F2)
        case "sports": return Color(light: 0x1F7A6A, dark: 0x74D3C2)
        case "nursing": return Color(light: 0xA4502F, dark: 0xF2A88A)
        case "brands": return Color(light: 0x4F7A2E, dark: 0xA9CB8D)
        case "more": return Color(light: 0x2A7A90, dark: 0x8FD3E6)
        default: return Theme.softB
        }
    }
}

/// A Browse tile's icon: its kind's drawing in its color, on a tint of it.
struct ShopTypeIcon: View {
    let type: String
    var size: CGFloat = 32

    var body: some View {
        let color = ShopStoreType.color(type)
        ShopIconShape(name: type)
            .stroke(color, style: StrokeStyle(lineWidth: 1.8 * size * 0.6 / 24, lineCap: .round, lineJoin: .round))
            .frame(width: size * 0.6, height: size * 0.6)
            .frame(width: size, height: size)
            .background(Circle().fill(color.opacity(0.15)))
            .accessibilityHidden(true)
    }
}

/// A store's letter tile, tinted by its type: its initials (StoreMonogram's rule) in its kind's color.
struct ShopTypeTile: View {
    let store: ShopStore
    var size: CGFloat = StoreMonogram.standard
    /// The name to take the initials from, where it differs from the store's (a brand in My sizes).
    var name: String? = nil

    var body: some View {
        let color = ShopStoreType.color(store.type)
        let initials = StoreMonogram.initials(name ?? store.name)
        Circle()
            .fill(color.opacity(0.15))
            .overlay(Circle().strokeBorder(color.opacity(0.4), lineWidth: 1.5))
            .frame(width: size, height: size)
            .overlay {
                Text(initials)
                    .font(.custom("Georgia-Bold", fixedSize: size * (initials.count > 1 ? 0.38 : 0.46)))
                    .foregroundStyle(color)
            }
            .accessibilityHidden(true)
    }
}
