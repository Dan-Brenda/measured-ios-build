// Phase 470 (Dan's answers and his OK on the mockup, 2026-11-04): "How should it fit?" and the Breast
// shape guide, the app's own screens, reached from My sizes, and "How should it fit?" also from a
// brand's page, under its "Why". The words and pictures are the card's (GuideData.swift, generated).
// Neither is in the first-run flow, and nothing here touches a size: the shape she chooses stays on the
// phone, shared with Safari's extension (Shared/SharedShape.swift).
//
// Dan's addendum, 2026-11-05: once she has chosen, her shape shows on Home and in My sizes, tops the list, and
// choosing confirms itself. One model, so every place moves at once. Honest impact only: nothing here touches a
// size, a rating or stock.

import SwiftUI
import UIKit

/// One picture: soft shapes on a tile, in the app's palette, drawn from the card's own numbers.
struct GuideArtView: View {
    let parts: [GuideArtPart]
    var size: CGFloat = 52

    var body: some View {
        Canvas { context, canvas in
            let scale = canvas.width / 64
            let tile = Path(roundedRect: CGRect(x: 0, y: 0, width: canvas.width, height: canvas.height), cornerRadius: 14 * scale)
            context.fill(tile, with: .color(Theme.blush))
            for part in parts {
                let path = GuideArtPath.path(part.path).applying(CGAffineTransform(scaleX: scale, y: scale))
                switch part.kind {
                case "form": context.fill(path, with: .color(Theme.guideForm))
                case "form2": context.fill(path, with: .color(Theme.guideForm2))
                default: context.stroke(path, with: .color(Theme.guideForm2), style: StrokeStyle(lineWidth: 1.8 * scale, lineCap: .round, lineJoin: .round))
                }
            }
        }
        .frame(width: size, height: size)
    }
}

/// A sign's small mark, look (b). A screen reader skips it, as it repeats the row's words.
struct FitMarkView: View {
    let path: String

    var body: some View {
        Canvas { context, canvas in
            let scale = canvas.width / 24
            let line = GuideArtPath.path(path).applying(CGAffineTransform(scaleX: scale, y: scale))
            context.stroke(line, with: .color(Theme.rose), style: StrokeStyle(lineWidth: 1.9 * scale, lineCap: .round, lineJoin: .round))
        }
        .frame(width: 24, height: 24)
        .accessibilityHidden(true)
    }
}

/// Absolute M, C, L and Z, all src/guideArt.js uses (src/shapeGuide.test.js holds it to that).
enum GuideArtPath {
    static func path(_ text: String) -> Path {
        var path = Path()
        let tokens = text.replacingOccurrences(of: "M", with: " M ").replacingOccurrences(of: "C", with: " C ")
            .replacingOccurrences(of: "L", with: " L ").replacingOccurrences(of: "Z", with: " Z ")
            .split(separator: " ").map(String.init)
        var index = 0
        func point() -> CGPoint? {
            guard index + 1 < tokens.count, let x = Double(tokens[index]), let y = Double(tokens[index + 1]) else { return nil }
            index += 2
            return CGPoint(x: x, y: y)
        }
        while index < tokens.count {
            let command = tokens[index]
            index += 1
            switch command {
            case "M":
                if let p = point() { path.move(to: p) }
            case "L":
                if let p = point() { path.addLine(to: p) }
            case "C":
                if let a = point(), let b = point(), let c = point() { path.addCurve(to: c, control1: a, control2: b) }
            case "Z":
                path.closeSubpath()
            default:
                break
            }
        }
        return path
    }
}

// MARK: How should a bra fit? (Phase 470's "How should it fit?"; retitled by Dan, 2026-11-27)

struct FitGuideView: View {
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                WholeWords(FitGuideWords.intro)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("fitIntro")
                WholeWords(FitGuideWords.firstStep)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("fitFirstStep")
                ForEach(FitGuideWords.signs, id: \.id) { sign in
                    Divider()
                    row(sign)
                }
                Divider()
                note(FitGuideWords.wirePoke, id: "fitWirePoke")
                note(FitGuideWords.doctor, id: "fitDoctor")
                note(FitGuideWords.lastLine, id: "fitLastLine")
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .frame(maxWidth: 640, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.page.ignoresSafeArea())
        .accessibilityIdentifier("fitGuide")
        .navigationTitle(FitGuideWords.title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func note(_ words: String, id: String) -> some View {
        WholeWords(words)
            .font(.footnote)
            .foregroundStyle(Theme.soft)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(words)
            .accessibilityIdentifier(id)
    }

    /// The mark beside the words at the usual text sizes; above them at the accessibility sizes.
    private func row(_ sign: FitGuideSign) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        return layout {
            FitMarkView(path: sign.mark)
            VStack(alignment: .leading, spacing: 4) {
                WholeWords(sign.see)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                    .accessibilityAddTraits(.isHeader)
                    .accessibilityIdentifier("fitSee-\(sign.id)")
                WholeWords("\(FitGuideWords.itMeans): \(sign.means)")
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
                WholeWords("\(FitGuideWords.tryThis): \(sign.tryThis)")
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
            }
        }
    }
}

// MARK: How should swim fit? and How should underwear fit? (Phase 523, Stage 2)

/// Phase 523, Stage 2 (Dan, 2026-11-27; RULEBOOK 523.9): a swim or underwear fit guide, laid out as the bra's is: the line
/// under the title, the first step, each sign (what she sees, "It often means", "Try"), then the last lines. No small
/// marks (none was drawn for them) and no doctor's line (Dan). Opened from the Fit guides sheet, with the swimUnderwear
/// flag on.
struct GarmentFitGuideView: View {
    let guide: GarmentFitGuide

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                WholeWords(guide.intro)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("fitIntro-\(guide.key)")
                WholeWords(guide.firstStep)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("fitFirstStep-\(guide.key)")
                ForEach(guide.signs, id: \.id) { sign in
                    Divider()
                    row(sign)
                }
                Divider()
                note(guide.closing, id: "fitClosing-\(guide.key)")
                note(guide.lastLine, id: "fitLastLine-\(guide.key)")
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .frame(maxWidth: 640, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.page.ignoresSafeArea())
        .accessibilityIdentifier("fitGuide-\(guide.key)")
        .navigationTitle(guide.title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func note(_ words: String, id: String) -> some View {
        WholeWords(words)
            .font(.footnote)
            .foregroundStyle(Theme.soft)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(words)
            .accessibilityIdentifier(id)
    }

    private func row(_ sign: GarmentFitSign) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            WholeWords(sign.see)
                .font(.headline)
                .foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("fitSee-\(sign.id)")
            if let means = sign.means {
                WholeWords("\(FitGuideWords.itMeans): \(means)")
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
            }
            WholeWords("\(FitGuideWords.tryThis): \(sign.tryThis)")
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: The Breast shape guide

/// The shape she chose, with Safari. A delete in either place clears it.
@MainActor
final class ShapeGuideModel: ObservableObject {
    static let shared = ShapeGuideModel()
    /// The Shop tab's card changed it (ShopBridge's "shape" call).
    static let didChange = Notification.Name("MeasuredShapeChanged")

    @Published private(set) var chosen: String?
    private let record: SharedShape?
    private var watchers: [NSObjectProtocol] = []

    private init() {
        record = ShopStorage.shared.sharedShape
        AppTestLaunch.seedShape(record)
        reload()
        // A delete in the app or in Safari, the Shop tab's card, or coming back from Safari.
        for name in [ShopStorage.didClear, ShapeGuideModel.didChange, UIApplication.didBecomeActiveNotification] {
            watchers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.reload() }
            })
        }
    }

    var chosenShape: ShapeGuideShape? {
        ShapeGuideWords.shapes.first { $0.id == chosen }
    }

    func reload() {
        chosen = record?.read()?.shape
    }

    /// Chooses one of the eight, or, with nil ("Not sure"), clears it.
    func choose(_ id: String?) {
        record?.write(SharedShapeRecord(shape: id, savedAt: SharedMeasurements.now))
        reload()
    }
}

/// Her shape's summary, on Home and in My sizes.
struct ShapeSummaryLabel: View {
    let shape: ShapeGuideShape

    var body: some View {
        HStack(alignment: .center, spacing: 10) {
            GuideArtView(parts: shape.art, size: 36)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                WholeWords(shape.yourLine)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                WholeWords(shape.summary)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
            }
        }
    }
}

struct ShapeGuideView: View {
    /// From her "Your shape" row: her card, on top of this list, where Back lets her change it.
    var opensChosen = false
    @ObservedObject private var model = ShapeGuideModel.shared
    @State private var openingChosen = false
    @State private var opened = false
    /// Phase 471: the shape her "Your shape" row opened, kept, so "Not sure" on that card leaves it on screen (as on
    /// a card opened from the list) instead of emptying it.
    @State private var openedShape: ShapeGuideShape?

    /// Her shape on top, the other seven in order.
    private var ordered: [ShapeGuideShape] {
        ShapeGuideWords.shapes.filter { $0.id == model.chosen } + ShapeGuideWords.shapes.filter { $0.id != model.chosen }
    }

    var body: some View {
        List {
            Section {
                WholeWords(ShapeGuideWords.top)
                    .foregroundStyle(Theme.ink)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(ShapeGuideWords.top)
                    .accessibilityIdentifier("shapeTop")
            }
            .listRowBackground(Theme.panel)
            Section {
                ForEach(ordered) { shape in
                    NavigationLink {
                        ShapeCardView(shape: shape, model: model)
                    } label: {
                        row(shape)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(label(shape))
                    .accessibilityAddTraits(.isButton)
                    .accessibilityIdentifier("shapeRow-\(shape.id)")
                }
                Button {
                    model.choose(nil)
                } label: {
                    WholeWords(ShapeGuideWords.notSure)
                        .font(.headline)
                        .foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(ShapeGuideWords.notSure)
                .accessibilityIdentifier("shapeNotSure")
            } footer: {
                VStack(alignment: .leading, spacing: 8) {
                    WholeWords(ShapeGuideWords.under)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(ShapeGuideWords.under)
                        .accessibilityIdentifier("shapeUnder")
                    WholeWords(ShapeGuideWords.exit)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(ShapeGuideWords.exit)
                        .accessibilityIdentifier("shapeExit")
                }
                .padding(.top, 8)
            }
            .listRowBackground(Theme.panel)
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Theme.page)
        .accessibilityIdentifier("shapeGuide")
        .navigationTitle(ShapeGuideWords.title)
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $openingChosen) {
            if let shape = openedShape {
                ShapeCardView(shape: shape, model: model)
            }
        }
        .onAppear {
            model.reload()
            if opensChosen && !opened, let shape = model.chosenShape {
                opened = true
                openedShape = shape
                var quietly = Transaction()
                quietly.disablesAnimations = true
                withTransaction(quietly) { openingChosen = true }
            }
        }
    }

    private func label(_ shape: ShapeGuideShape) -> String {
        let chosen = model.chosen == shape.id ? " \(ShapeGuideWords.chosen)." : ""
        return "\(shape.name). \(shape.desc)\(chosen)"
    }

    private func row(_ shape: ShapeGuideShape) -> some View {
        HStack(alignment: .center, spacing: 10) {
            GuideArtView(parts: shape.art)
            VStack(alignment: .leading, spacing: 2) {
                WholeWords(shape.name)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                WholeWords(shape.desc)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
                if model.chosen == shape.id {
                    WholeWords(ShapeGuideWords.chosen)
                        .font(.footnote.weight(.bold))
                        .foregroundStyle(Theme.rose)
                }
            }
        }
        .padding(.vertical, 2)
    }
}

struct ShapeCardView: View {
    let shape: ShapeGuideShape
    @ObservedObject var model: ShapeGuideModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// "Saved", only right after she chooses.
    @State private var justChose = false

    private var arrives: AnyTransition {
        reduceMotion ? .identity : .scale(scale: 0.92).combined(with: .opacity)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                GuideArtView(parts: shape.art, size: 120)
                    .accessibilityElement()
                    .accessibilityLabel(shape.alt)
                    .accessibilityAddTraits(.isImage)
                    .accessibilityIdentifier("shapeCardIcon")
                WholeWords(shape.desc)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("shapeCardDesc")
                if !shape.tip.isEmpty {
                    WholeWords(shape.tip)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.ink)
                        .accessibilityIdentifier("shapeCardTip")
                }
                heading(ShapeGuideWords.suit)
                ForEach(Array(shape.styleGroups.enumerated()), id: \.offset) { _, group in
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(group.styles, id: \.self) { style in
                            WholeWords(style)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Theme.ink)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(10)
                                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line))
                                .accessibilityIdentifier("shapeCardStyle-\(style)")
                        }
                        if !group.reason.isEmpty {
                            WholeWords(group.reason)
                                .font(.footnote)
                                .foregroundStyle(Theme.soft)
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 4) {
                    heading(ShapeGuideWords.harder)
                    WholeWords(shape.harder)
                        .foregroundStyle(Theme.ink)
                        .accessibilityIdentifier("shapeCardHarder")
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.blush))
                WholeWords(ShapeGuideWords.closing)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(ShapeGuideWords.closing)
                    .accessibilityIdentifier("shapeCardClosing")
                if model.chosen == shape.id {
                    HStack(spacing: 6) {
                        Image(systemName: "checkmark.circle.fill")
                            .accessibilityHidden(true)
                        WholeWords(ShapeGuideWords.chosen, alignment: .center)
                    }
                    .font(.headline)
                    .foregroundStyle(Theme.rose)
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(ShapeGuideWords.chosen)
                    .accessibilityIdentifier("shapeCardChosen")
                    .transition(arrives)
                    if justChose {
                        WholeWords(ShapeGuideWords.savedApp, alignment: .center)
                            .font(.subheadline)
                            .foregroundStyle(Theme.ink)
                            .frame(maxWidth: .infinity)
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(ShapeGuideWords.savedApp)
                            .accessibilityIdentifier("shapeSavedLine")
                            .transition(arrives)
                    }
                    Button {
                        justChose = false
                        model.choose(nil)
                    } label: {
                        WholeWords(ShapeGuideWords.notSure, alignment: .center)
                            .font(.headline)
                            .foregroundStyle(Theme.rose)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(ShapeGuideWords.notSure)
                    .accessibilityIdentifier("shapeCardNotSure")
                } else {
                    Button {
                        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.28)) {
                            justChose = true
                            model.choose(shape.id)
                        }
                        AccessibilityNotification.Announcement(ShapeGuideWords.savedApp).post()
                    } label: {
                        WholeWords(ShapeGuideWords.choose, alignment: .center)
                            .font(.headline)
                            .foregroundStyle(Theme.cream)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.iconRose))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(ShapeGuideWords.choose): \(shape.name)")
                    .accessibilityIdentifier("shapeChoose")
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .frame(maxWidth: 640, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.page.ignoresSafeArea())
        .sensoryFeedback(trigger: model.chosen) { _, now in
            now == shape.id ? .impact(weight: .light) : nil
        }
        .accessibilityIdentifier("shapeCard")
        .navigationTitle(shape.name)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func heading(_ words: String) -> some View {
        WholeWords(words)
            .font(.headline)
            .foregroundStyle(Theme.ink)
            .accessibilityAddTraits(.isHeader)
    }
}
