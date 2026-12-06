// Phase 513 (SU-10 and SU-11; RULEBOOK 497.11, 509.8, 512.1, 512.9 to 512.12): the app's swim and underwear parts, with
// the swimUnderwear flag on only. With it off, nothing here is shown and every screen is what it was.
//
// No sizing in Swift: Home's tab card, My sizes' Swim and Underwear and the scanner's Beta answers are
// ios/mysizes/garments.js's, in My sizes' own engine (MySizesEngine), on the swim and underwear charts on file, through
// the popup's own card code (src/garmentCard.js). Every word is Dan's, word for word: the engine's words come with its
// answers; the few the views say themselves are below, and ios/ios.test.js holds them to garments.js and RULEBOOK.

import SwiftUI

// MARK: The engine's answers, as Swift reads them

/// Home's tab card (mySizesHomeCard()): each tab's label and sizes, and what a size needs that she hasn't saved.
struct HomeTabCard: Codable, Equatable {
    struct Ask: Codable, Equatable {
        let line: String
        let link: String
    }
    struct Bra: Codable, Equatable {
        let label: String
        let size: String?
    }
    struct Swim: Codable, Equatable {
        let label: String
        let top: String?
        let bottom: String?
        let topWord: String
        let bottomWord: String
        /// Phase 520 (the 1.1.0 audit, F6.6; RULEBOOK words N13): where a piece has no size, its badge ("Outside standard
        /// sizes") in the size's place.
        let topBadge: String?
        let bottomBadge: String?
        let ask: Ask?
    }
    struct Underwear: Codable, Equatable {
        let label: String
        let size: String?
        /// Phase 520 (F6.6): as Swim's pieces.
        let badge: String?
        let ask: Ask?
    }

    let ok: Bool
    let tabs: [String]?
    let info: String?
    let infoLabel: String?
    let yourMeasurements: String?
    let bra: Bra?
    let swim: Swim?
    let underwear: Underwear?
}

/// One size on a brand's row in My sizes' Swim or Underwear: the piece ("Top"), the size, the badge.
struct MySizesGarmentCell: Codable, Hashable {
    let garment: String
    let piece: String?
    let size: String?
    let badge: String?
    let tone: String?
    let missing: [String]?
    /// Phase 520 (the 1.1.0 audit, F6.5; RULEBOOK words N11, N12): what a piece that needs a measurement asks for ("Add your
    /// hips", "Add your waist and hips"), where it was drawn as nothing.
    let ask: String?
}

struct MySizesGarmentRow: Codable, Hashable, Identifiable {
    let id: String
    let name: String
    let search: String
    let accessibility: String
    let cells: [MySizesGarmentCell]
}

/// Her usual size for one garment (the usual conversion, Fair Match), or what it needs.
struct MySizesUsual: Codable, Hashable {
    let garment: String
    let title: String
    let size: String?
    let badge: String?
    let tone: String?
    let missing: [String]?
}

/// My sizes' Swim and Underwear (mySizesGarments()).
struct MySizesGarments: Codable, Equatable {
    let ok: Bool
    let usual: [String: MySizesUsual]?
    let reason: String?
    let needsWaistHips: Bool?
    let swim: [MySizesGarmentRow]?
    let underwear: [MySizesGarmentRow]?
    /// Phase 523, Stage 2 (D): each tab grouped by the size each brand gives her.
    var groups: MySizesGarmentGroups? = nil
}

// MARK: The words the views say themselves (RULEBOOK 497.11, 512.9 to 512.12)

/// Home's "Fit guides" row and its sheet, as Dan's approved `fit-guides.png` draws them (RULEBOOK 512.11).
enum FitGuidesWords {
    static let title = "Fit guides"
    static let line = "How it should fit, your breast shape"
    static let sheetLine = "What a good fit looks like, and how your shape changes what to pick."
    static let done = "Done"
    static let fitLine = "Band, cups, straps and wire, checked in the mirror"
    static let shapeLine = "Find your shape and the styles that suit it"
}

/// My sizes' categories and Saved's kinds (RULEBOOK 497.11, 512.12), as ios/mysizes/garments.js MY_GARMENT_WORDS.
enum MySizesGarmentWords {
    static let bras = "Bras"
    static let swim = "Swim"
    static let underwear = "Underwear"
    static let atEachBrand = "At each brand"
    static let kinds: [String: String] = ["bra": "Bra", "swim_top": "Swim top", "swim_bottom": "Swim bottom", "one_piece": "One-piece", "swim_set": "Swim set", "underwear": "Underwear"]
}

/// The scanner's swim and underwear words the views say themselves (RULEBOOK 512.9, 512.10), as garments.js
/// SCAN_GARMENT_WORDS. Phase 541 (Dan, 2026-12-05): "Beta" removed everywhere a shopper sees it; the name stays, inside.
enum ScanBetaWords {
    static let report = "Report a wrong answer"
    static let addMyMeasurements = "Add my measurements"
    static let hint = "Point at the brand's tag or the size label sewn inside."
    static let couldNotReadLine = "Try the size label sewn inside, turn on the light, or type it."
    static let couldNotReadLineNoLight = "Try the size label sewn inside, move to better light, or type it."
    static let homeLine = "Hold a tag to the camera. See if it's your size."
    static let homeHint = "Opens the camera to read a tag."
    /// Phase 541 (Dan's mockup 2): "Change"'s list is today's "What are you holding?" and its five garments, word for word
    /// as ios/mysizes/garments.js SCAN_GARMENT_WORDS has them (512.9).
    static let whatHolding = "What are you holding?"
    static let aBra = "A bra"
    static let aSwimTop = "A swim top"
    static let aSwimBottom = "A swim bottom"
    static let aOnePiece = "A one-piece"
    static let underwear = "Underwear"
}

// MARK: Home's Fit guides sheet (Dan's `fit-guides.png`, 2026-11-17)

/// Which guide a row of the sheet opens, as Home's two tiles opened them before. Phase 523, Stage 2: and the swim and
/// underwear fit guides.
enum HomeGuide: String, Identifiable, Hashable {
    case fit, swim, underwear, shape
    var id: String { rawValue }
}

/// The short sheet listing the guides; a row opens its guide on Home, as the tiles did. A future guide is one more row.
struct FitGuidesSheet: View {
    var choose: (HomeGuide) -> Void
    var close: () -> Void
    @ObservedObject private var shapes = ShapeGuideModel.shared
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline) {
                    Text(FitGuidesWords.title)
                        .font(Theme.heading(24))
                        .foregroundStyle(Theme.inkB)
                        .accessibilityAddTraits(.isHeader)
                    Spacer()
                    // The app's own button, not a toolbar placement (Phase 506's check, item 8).
                    Button(FitGuidesWords.done, action: close)
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Theme.sizeB)
                        .frame(minWidth: 44, minHeight: 44)
                        .accessibilityIdentifier("fitGuidesDone")
                }
                WholeWords(FitGuidesWords.sheetLine)
                    .font(.subheadline)
                    .foregroundStyle(Theme.softB)
                row(title: FitGuideWords.title, line: FitGuidesWords.fitLine, id: "fitGuidesRowFit") {
                    Image(systemName: "info.circle")
                        .font(.title3)
                        .foregroundStyle(Theme.sizeB)
                } action: { choose(.fit) }
                // Phase 523, Stage 2 (Dan, 2026-11-27): the swim and underwear guides, under the bra's.
                if AppFlags.swimUnderwear {
                    ForEach([GarmentFitGuides.swim, GarmentFitGuides.underwear], id: \.key) { guide in
                        row(title: guide.title, line: guide.sheetLine, id: "fitGuidesRow-\(guide.key)") {
                            Image(systemName: "info.circle")
                                .font(.title3)
                                .foregroundStyle(Theme.sizeB)
                        } action: { choose(guide.key == "swim" ? .swim : .underwear) }
                    }
                }
                row(title: ShapeGuideWords.title, line: FitGuidesWords.shapeLine, id: "fitGuidesRowShape") {
                    GuideArtView(parts: (shapes.chosenShape ?? ShapeGuideWords.shapes[0]).art, size: 26)
                } action: { choose(.shape) }
            }
            .padding(20)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.pageB)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("fitGuidesSheet")
    }

    private func row<Icon: View>(title: String, line: String, id: String, @ViewBuilder icon: () -> Icon, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            // Run 1 (the largest text): beside the icon, the guide's name took a word a line; at the accessibility sizes
            // the icon goes above, as the drawings go above their boxes.
            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
                : AnyLayout(HStackLayout(spacing: 12))
            layout {
                icon()
                    .frame(width: 40, height: 40)
                    .background(Circle().fill(Theme.blush))
                    .accessibilityHidden(true)
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        WholeWords(title)
                            .font(.body.weight(.bold))
                            .foregroundStyle(Theme.inkB)
                        WholeWords(line)
                            .font(.subheadline)
                            .foregroundStyle(Theme.softB)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Text("\u{203A}")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Theme.softB)
                        .accessibilityHidden(true)
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardB(radius: 16)
            .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(line)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier(id)
    }
}

// MARK: My sizes' Swim and Underwear (RULEBOOK 497.11, 512.12)

/// "Your Measured Sizes" (each garment's usual size, alone: Phase 523, C), the waist and hips row where neither is
/// saved, and each brand with a chart, as rows inside My sizes' own list.
struct MySizesGarmentSections: View {
    let garments: MySizesGarments
    /// "swim" or "underwear".
    let category: String
    let query: String
    /// Phase 523, Stage 2 (D): the cards opened with "+[n] more", and the refusals line, kept by My sizes.
    @Binding var expanded: Set<String>
    @Binding var refusalsOpen: Set<String>
    /// Phase 533: My sizes draws her sizes, then its "Cards / List" switch, then the brands (the cards here, or its List),
    /// so this draws one part or the other; both, as before, by default.
    var showsUsual = true
    var showsBrands = true
    var addWaistHips: () -> Void
    /// Run 1 (the largest text, iPhone): beside each other, the badge left the reason a column one word wide, so at
    /// the accessibility sizes the reason goes under the badge, as underbust's drawing goes above its box.
    @Environment(\.dynamicTypeSize) private var typeSize

    private var pieceLayout: AnyLayout {
        typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8))
    }

    private var usual: [MySizesUsual] {
        let keys = category == "swim" ? ["swim_top", "swim_bottom", "one_piece"] : ["underwear"]
        return keys.compactMap { garments.usual?[$0] }
    }

    private var allRows: [MySizesGarmentRow] { (category == "swim" ? garments.swim : garments.underwear) ?? [] }

    private var rows: [MySizesGarmentRow] {
        let all = allRows
        let wanted = query.trimmingCharacters(in: .whitespaces).lowercased()
        return wanted.isEmpty ? all : all.filter { $0.search.contains(wanted) }
    }

    var body: some View {
        if showsUsual, query.trimmingCharacters(in: .whitespaces).isEmpty {
            Section {
                // Phase 523 (UX-7, C; Dan, 2026-11-26): her own sizes stand alone, with no badge and no line under them.
                ForEach(usual, id: \.garment) { u in usualRow(u) }
                // Neither saved (RULEBOOK 512.12), or a size here that needs one she hasn't saved. Phase 520 (the 1.1.0 audit,
                // F6.5; RULEBOOK 513.4): or a brand's piece that needs one (her waist, with her hips saved).
                if garments.needsWaistHips == true || usual.contains(where: { $0.missing != nil })
                    || allRows.contains(where: { $0.cells.contains { $0.missing != nil } }) {
                    Button(action: addWaistHips) {
                        VStack(alignment: .leading, spacing: 4) {
                            WholeWords(HomeView.addWaistHipsLine)
                                .font(.subheadline)
                                .foregroundStyle(Theme.soft)
                            WholeWords(HomeView.addWaistHipsLink + " \u{203A}")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Theme.rose)
                        }
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(HomeView.addWaistHipsLink)
                    .accessibilityValue(HomeView.addWaistHipsLine)
                    .accessibilityAddTraits(.isButton)
                    .accessibilityIdentifier("mySizesAddWaistHips")
                }
            } header: {
                // Phase 523 (Shop option 1): her sizes' garment beside the heading, in the rose, as Shop draws it.
                HStack(spacing: 8) {
                    ShopGarmentIcon(garment: category, size: 18, color: Theme.rose)
                    WholeWords(MySizesView.measuredSizesHeading)
                        .accessibilityIdentifier("mySizesUsualHeading")
                }
            }
            // Phase 523, Stage 2 (D, as drawn): her sizes in the colored card.
            .listRowBackground(Theme.blush)
        }
        // Phase 523, Stage 2 (D; Dan, 2026-11-27): not searching, the brands grouped by the size each gives her; searching,
        // each brand that matches its own row, as before.
        if !showsBrands {
            EmptyView()
        } else if query.trimmingCharacters(in: .whitespaces).isEmpty, let groups = tabGroups {
            MySizesGroupedSections(groups: groups, tab: category, open: nil, expanded: $expanded, refusalsOpen: $refusalsOpen)
        } else {
            Section {
                ForEach(rows) { row in brandRow(row) }
            } header: {
                WholeWords(MySizesGarmentWords.atEachBrand)
            }
        }
    }

    private var tabGroups: MySizesGroups? {
        category == "swim" ? garments.groups?.swim : garments.groups?.underwear
    }

    private func usualRow(_ u: MySizesUsual) -> some View {
        HStack(alignment: .firstTextBaseline) {
            WholeWords(u.title)
                .font(.headline)
                .foregroundStyle(Theme.ink)
            Spacer(minLength: 8)
            // A garment sized by a measurement she hasn't saved shows no size; the row above asks for it.
            if let size = u.size {
                Text(size)
                    .font(Theme.heading(26))
                    .foregroundStyle(Theme.rose)
            } else if let badge = u.badge {
                // Phase 520 (the 1.1.0 audit, F6.6; RULEBOOK words N13): "Outside standard sizes", where the title stood alone.
                MySizesBadge(text: badge, tone: u.tone ?? "neutral")
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("mySizesUsual-\(u.garment)")
    }

    private func brandRow(_ row: MySizesGarmentRow) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            // Phase 523, Stage 2 (D, as drawn): the brand's letter tile beside its name.
            HStack(spacing: 10) {
                MySizesBrandTile(id: row.id, name: row.name)
                WholeWords(row.name)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
            }
            ForEach(row.cells, id: \.garment) { cell in
                pieceLayout {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        if let piece = cell.piece {
                            Text(piece)
                                .font(.subheadline)
                                .foregroundStyle(Theme.soft)
                        }
                        if let size = cell.size {
                            Text(size)
                                .font(.title3.weight(.semibold))
                                .foregroundStyle(Theme.ink)
                        } else if let ask = cell.ask {
                            // Phase 520 (F6.5): what the piece needs; the row above it opens the form at waist and hips.
                            Text(ask)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(Theme.rose)
                        }
                    }
                    if let badge = cell.badge {
                        MySizesBadge(text: badge, tone: cell.tone ?? "uncertain")
                    }
                }
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.accessibility)
        .accessibilityIdentifier("mySizesGarmentRow-\(row.id)")
    }
}
