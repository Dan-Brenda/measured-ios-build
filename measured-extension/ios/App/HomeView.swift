// Phase 415 (Dan's decisions, 2026-10-10, after his and Caitlin's first real
// use of the Shop-first build: "It's not welcoming"):
//
// 1. The welcome, the first time the app opens: the name, a short warm
//    slogan, one sentence on what it does, and her two measurements right
//    there with "How do I measure?". That is the only setup, and she can skip
//    it. Then three short hints, each shown once at the moment it matters
//    (HintBubble): entering measurements, how to shop in the app, and where
//    her size shows on a bra page.
// 2. Home, the first tab, kept very simple: the name and slogan, her size and
//    measurements, "Update measurements", a big "Start shopping", and her
//    favourite and recent stores.
//
// Her size here is My sizes' (MySizesModel, the calculator's engine on the
// phone); nothing leaves it.
//
// Phase 470 (Dan, 2026-11-05: in the app, the guides can't be hidden): "How should
// it fit?" and the Breast shape guide, right under "Start shopping", side by side whether or not
// she has chosen. Once she has, the second is "Your shape" and her shape's name, opening her card (his
// addendum; ANSWERS_470_WORDS: her styles stay on My sizes and her card, so both fit on the smallest iPhone).

// Phase 502 (UX-3+4 of the 1.1.0 redesign, round 3, approved in MERGE_497.md; RULEBOOK 497.5, 497.7, 497.8): Home,
// option B. Her size centered with no card ("Your size / [size] / From your measurements: [...] / It may not be the size
// you wear now. [?] / Update measurements"), the "?" opening Phase 460's whole line and its button; "Ways to use it",
// three job cards (Shop online, the one rose card, with the storefront; Scan a tag in a store, its icon blue; Your size
// at each brand, amber), their names read from the data (ShopDirectory); the two guides; "Your stores" (StoreShelf).
// "My sizes" leaves the size card (the third card opens it). The iPad: two columns. Phase 464's rule stands: on the
// smallest iPhone the cards and both guides sit above the tab bar (AppPolish464UITests, a gate in the Mac run).

import Combine
import SwiftUI

struct HomeView: View {
    @ObservedObject var mySizes: MySizesModel
    @ObservedObject var places: ShopPlaces
    /// Opens the Shop tab on its stores.
    var startShopping: () -> Void
    /// Opens the Shop tab in a store.
    var openStore: (ShopStore) -> Void
    /// My sizes, for her size at each brand.
    var openMySizes: () -> Void
    /// Phase 541 (Dan's mockup 3, option C): Saved, where the tags scanned today are, from the scan card's row.
    var openSaved: () -> Void = {}
    /// Phase 541: the tags scanned today, for the scan card's "Scanned today ([n])" row.
    @ObservedObject private var today = ScannedToday.shared
    @State private var updating = false
    /// Phase 508 (SU-2): Update measurements opened from "Add waist and hips", at its optional group.
    @State private var updatingAtOptional = false
    /// Phase 460: the size she wears now, in a sheet.
    @State private var choosingWearNow = false
    /// Phase 502: the "?" after "It may not be the size you wear now.": Phase 460's whole line and its button.
    @State private var showingMore = false
    /// Phase 460: tapping the re-measure reminder opens "Update measurements" here.
    @ObservedObject private var reminder = MeasureReminder.shared
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    /// Phase 470: a screen as short as the iPhone SE's, where a little less air keeps the two guides in view.
    @State private var shortPhone = false
    /// Phase 470: shown, never sized from.
    @ObservedObject private var shapes = ShapeGuideModel.shared
    /// Phase 513 (RULEBOOK 512.1): the tab card's info button, open.
    @State private var showingInfo = false
    /// Phase 513 (Dan's fit-guides.png): the Fit guides sheet, and the guide a row of it opens on Home.
    @State private var showingGuides = false
    @State private var pushedGuide: HomeGuide?

    /// The line under her size where she hasn't said what she wears now.
    static let generalLine = "It may not be the size you wear now: each store labels sizes its own way, and Measured Size shows yours in theirs."
    /// Phase 502 (RULEBOOK 497.5): its first sentence, under her size, with the "?" that opens the whole line.
    static let shortLine = "It may not be the size you wear now."
    /// Phase 508 (SU-2, RULEBOOK 497.5): the row with the swimUnderwear flag on and neither waist nor hips saved.
    static let addWaistHipsLine = "For swim and underwear sizes, add your waist and hips."
    static let addWaistHipsLink = "Add waist and hips"

    private var large: Bool { typeSize.isAccessibilitySize }
    /// Phase 502 (round 3): on the iPad, two columns, her size and the job cards on the left, her stores and the guides on the right.
    private var twoColumns: Bool { sizeClass == .regular && !large }

    var body: some View {
        // Phase 508 (the pre-run review): read here, so a change to it runs body again and the sheet is built with the
        // current value. Read only inside the sheet's closure, the first presentation could see the old one and open the
        // plain form (SwiftUI builds the content from the closure of the last body run).
        let opensAtGroup = updatingAtOptional
        return ScrollView {
            if twoColumns {
                HStack(alignment: .top, spacing: 32) {
                    VStack(alignment: .leading, spacing: 22) {
                        header
                        homeSizes
                        if let age = mySizes.ageLine { ageLine(age) }
                        jobs
                        // Phase 513 (Dan's fit-guides.png): one row under the jobs, in place of the two tiles.
                        if AppFlags.swimUnderwear { fitGuidesRow }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    VStack(alignment: .leading, spacing: 22) {
                        if !AppFlags.swimUnderwear { guides }
                        stores
                    }
                    .padding(.top, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.horizontal, 28)
                .padding(.vertical, 16)
                .frame(maxWidth: 1100, alignment: .leading)
                .frame(maxWidth: .infinity)
            } else {
                // On a screen as short as the iPhone SE's (375 by 667), tighter, so the three cards and both guides end
                // above the tab bar at 584 points (Phase 464's rule; run 43450461558 measured the bar there).
                VStack(alignment: .leading, spacing: shortPhone ? 6 : 18) {
                    header
                    homeSizes
                    if let age = mySizes.ageLine { ageLine(age) }
                    jobs
                    // Phase 513 (Dan's fit-guides.png): one row under the jobs, in place of the two tiles.
                    if AppFlags.swimUnderwear { fitGuidesRow } else { guides }
                    stores
                }
                .padding(.horizontal, shortPhone ? 16 : 20)
                .padding(.vertical, shortPhone ? 6 : 16)
                .frame(maxWidth: 640, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
        }
        .onGeometryChange(for: Bool.self) { $0.size.width < 400 && $0.size.height < 620 } action: { shortPhone = $0 }
        // Phase 464 (Dan's brief, item 4): scrolled, the logo and her size no longer slide under a bare status bar.
        .scrollEdgeBar()
        .background(Theme.pageB)
        .toolbar(.hidden, for: .navigationBar)
        .sheet(isPresented: $updating, onDismiss: { updatingAtOptional = false }) {
            // Phase 508: from "Add waist and hips", at the optional group; otherwise as before.
            if opensAtGroup {
                MySizesFormView(model: mySizes, startAtOptional: true)
            } else {
                MySizesFormView(model: mySizes)
            }
        }
        .sheet(isPresented: $choosingWearNow) {
            WearNowFormView(model: mySizes)
        }
        // Phase 513: the Fit guides sheet; a row closes it and opens its guide here, as the tiles did.
        .sheet(isPresented: $showingGuides) {
            FitGuidesSheet(choose: { guide in
                showingGuides = false
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { pushedGuide = guide }
            }, close: { showingGuides = false })
            // Phase 520 (Dan's answer 3, 2026-11-24): at the accessibility sizes, full height, so the guides show with the
            // sheet's line (at half height its rows were below it), as the scan sheet (520.11). Phase 523, Stage 2: with
            // four guides, the same (Dan's answer 3): at the default sizes it opens at half height and a swipe raises it.
            .presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .navigationDestination(item: $pushedGuide) { guide in
            switch guide {
            case .fit:
                FitGuideView()
                    .toolbar(.visible, for: .navigationBar)
            case .swim:
                GarmentFitGuideView(guide: GarmentFitGuides.swim)
                    .toolbar(.visible, for: .navigationBar)
            case .underwear:
                GarmentFitGuideView(guide: GarmentFitGuides.underwear)
                    .toolbar(.visible, for: .navigationBar)
            case .shape:
                ShapeGuideView(opensChosen: shapes.chosenShape != nil)
                    .toolbar(.visible, for: .navigationBar)
            }
        }
        .onAppear {
            mySizes.open()
            // Phase 541: a list from another day goes first; the row shows only today's tags.
            today.clearIfNewDay()
        }
        .onReceive(NotificationCenter.default.publisher(for: ShopStorage.didChange)) { _ in
            mySizes.reload()
        }
        // Phase 460: from the reminder, "Update measurements" (RootView has brought Home to the front).
        .onReceive(reminder.$opensUpdate) { opens in
            guard opens else { return }
            reminder.opensUpdate = false
            showingMore = false
            choosingWearNow = false
            updating = true
        }
        .accessibilityIdentifier("home")
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 12) {
            BrandMark(size: shortPhone ? 40 : 46)
            VStack(alignment: .leading, spacing: 2) {
                WholeWords("Measured Size")
                    .font(Theme.heading(shortPhone ? 23 : 26))
                    .foregroundStyle(Theme.inkB)
                    .accessibilityAddTraits(.isHeader)
                WholeWords(Welcome.slogan)
                    .font(.subheadline)
                    .foregroundStyle(Theme.softB)
            }
        }
        .padding(.top, shortPhone ? 2 : 8)
        // Round 3: room between the slogan and "Your size" (they touched in round 2).
        .padding(.bottom, shortPhone ? 4 : 0)
    }

    // MARK: Phase 513 (SU-10): the tab card, with the swimUnderwear flag on (Dan's home-sizes.png; RULEBOOK 512.1, 512.11)

    /// With the flag on and her sizes worked out, one rose card with Bra, Swim and Underwear inside; otherwise, as before.
    @ViewBuilder private var homeSizes: some View {
        if AppFlags.swimUnderwear, mySizes.state == .ready, let card = mySizes.homeCard, card.ok, let your = mySizes.list?.your {
            tabCard(card, braSize: your.size)
        } else {
            sizeBlock
        }
    }

    /// Phase 513 (SU-10; Dan's home-sizes.png, 2026-11-17): the tab she picked last, kept with her stores (ShopPlaces), so
    /// "Delete my saved data" forgets it too; the bra's until she picks one.
    private var shownTab: String { places.homeSizeTab }

    /// "Bra / Swim / Underwear", her size for the tab, every measurement behind "Your measurements ›" so the card never
    /// grows, and a size that needs a measurement she hasn't saved asking for it in place.
    private func tabCard(_ card: HomeTabCard, braSize: String) -> some View {
        VStack(alignment: .center, spacing: shortPhone ? 2 : 6) {
            tabPicker(card.tabs ?? [])
            switch shownTab {
            case "swim":
                if let swim = card.swim {
                    infoLabel(swim.label, card)
                    HStack(alignment: .top, spacing: 28) {
                        if let top = swim.top {
                            sizePiece(top, word: swim.topWord, id: "homeSwimTop")
                        } else if let badge = swim.topBadge {
                            badgePiece(badge, word: swim.topWord, id: "homeSwimTop")
                        }
                        if let bottom = swim.bottom {
                            sizePiece(bottom, word: swim.bottomWord, id: "homeSwimBottom")
                        } else if let badge = swim.bottomBadge {
                            // Phase 520 (the 1.1.0 audit, F6.6; RULEBOOK words N13): "Outside standard sizes", not an empty place.
                            badgePiece(badge, word: swim.bottomWord, id: "homeSwimBottom")
                        }
                    }
                    if let ask = swim.ask { askInPlace(ask) }
                }
            case "underwear":
                if let underwear = card.underwear {
                    infoLabel(underwear.label, card)
                    if let size = underwear.size {
                        bigSize(size, label: underwear.label, id: "homeUnderwearSize")
                    } else if let badge = underwear.badge {
                        // Phase 520 (F6.6; N13): the badge in the size's place, where the card was empty between its lines.
                        MySizesBadge(text: badge, tone: "neutral")
                            .padding(.vertical, shortPhone ? 4 : 10)
                            .accessibilityIdentifier("homeUnderwearSize")
                    }
                    if let ask = underwear.ask { askInPlace(ask) }
                }
            default:
                infoLabel(card.bra?.label ?? "", card)
                bigSize(braSize, label: card.bra?.label ?? "", id: "homeYourSize")
                // No hedge beside her size (Dan's rule, RULEBOOK 512.2; the coordinator, ANSWERS_513_RUN.md, 2026-11-21): "It may
                // not be the size you wear now." and its "?" are not on the card; the ⓘ carries the explanation, and "Add the
                // size you wear now" stays in My sizes. With the flag off, Home keeps them (sizeBlock).
            }
            Button { updating = true } label: {
                WholeWords((card.yourMeasurements ?? "") + " \u{203A}", alignment: .center)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.sizeB)
                    .frame(minHeight: shortPhone ? 26 : 36)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(card.yourMeasurements ?? "")
            .accessibilityIdentifier("homeUpdate")
        }
        .padding(.horizontal, shortPhone ? 10 : 14)
        .padding(.vertical, shortPhone ? 6 : 12)
        .frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Theme.blush))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.blushLine))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("homeSizeCard")
    }

    /// The three tabs: a control of the app's own (not a system segmented control), the picked one in rose.
    private func tabPicker(_ names: [String]) -> some View {
        let keys = ["bra", "swim", "underwear"]
        // Run 1 (the largest text): three across, "Underwear" was cut short and drawn smaller, so at the accessibility
        // sizes the three stack, each the same size.
        let layout = large ? AnyLayout(VStackLayout(spacing: 2)) : AnyLayout(HStackLayout(spacing: 2))
        return layout {
            ForEach(Array(keys.indices), id: \.self) { index in
                let key = keys[index]
                let name = index < names.count ? names[index] : key
                let picked = shownTab == key
                Button { places.pickHomeSizeTab(key) } label: {
                    Text(name)
                        .font(.subheadline.weight(picked ? .semibold : .regular))
                        .foregroundStyle(picked ? Theme.cream : Theme.inkB)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .frame(maxWidth: .infinity, minHeight: shortPhone ? 30 : 36)
                        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(picked ? Theme.primaryB : Color.clear))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(name)
                .accessibilityAddTraits(picked ? [.isButton, .isSelected] : .isButton)
                .accessibilityIdentifier("homeSizeTab-\(key)")
            }
        }
        .padding(2)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.cardB))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.blushLine))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("homeSizeTabs")
    }

    /// "Your Measured Size" and its info button, which opens Dan's words (RULEBOOK 512.1).
    private func infoLabel(_ label: String, _ card: HomeTabCard) -> some View {
        HStack(alignment: .center, spacing: 4) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.softB)
                // Run 1 (the largest text): the label took a word a line beside the ⓘ; it is given the room first.
                .layoutPriority(1)
                .accessibilityHidden(true)
            Button { showingInfo = true } label: {
                Image(systemName: "info.circle")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.sizeB)
                    .frame(minWidth: 30, minHeight: shortPhone ? 24 : 30)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(card.infoLabel ?? "")
            .accessibilityIdentifier("homeSizeInfo")
            .popover(isPresented: $showingInfo) {
                ViewThatFits(in: .vertical) {
                    infoContent(card)
                    ScrollView { infoContent(card) }
                }
                .frame(idealWidth: 320, maxWidth: large ? .infinity : 360, alignment: .leading)
                // Run 1 (the largest text): a popover on the iPhone left the words a word or two a line, over the tab bar;
                // at the accessibility sizes it opens as a sheet, the full width.
                .presentationCompactAdaptation(large ? .sheet : .popover)
                .presentationDetents(large ? Set([PresentationDetent.medium, .large]) : Set([PresentationDetent.large]))
                .presentationDragIndicator(large ? .visible : .automatic)
                .accessibilityElement(children: .contain)
                .accessibilityIdentifier("homeSizeInfoView")
            }
        }
    }

    private func infoContent(_ card: HomeTabCard) -> some View {
        WholeWords(card.info ?? "")
            .font(.subheadline)
            .foregroundStyle(Theme.inkB)
            .padding(18)
            .accessibilityIdentifier("homeSizeInfoText")
    }

    /// One size, large, read by VoiceOver with its label ("Your Measured Size, 32DDD").
    private func bigSize(_ size: String, label: String, id: String) -> some View {
        Text(size)
            .font(Theme.heading(shortPhone ? 40 : 56))
            .foregroundStyle(Theme.sizeB)
            .minimumScaleFactor(0.6)
            .lineLimit(1)
            .accessibilityLabel("\(label), \(size)")
            .accessibilityIdentifier(id)
    }

    /// Swim's Top and Bottom: the size, and its word under it.
    private func sizePiece(_ size: String, word: String, id: String) -> some View {
        VStack(spacing: 0) {
            Text(size)
                .font(Theme.heading(shortPhone ? 34 : 46))
                .foregroundStyle(Theme.sizeB)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            Text(word)
                .font(.footnote)
                .foregroundStyle(Theme.softB)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(word), \(size)")
        .accessibilityIdentifier(id)
    }

    /// Phase 520 (the 1.1.0 audit, F6.6; RULEBOOK words N13): a piece with no size, its badge ("Outside standard sizes")
    /// in the size's place, and its word under it.
    private func badgePiece(_ badge: String, word: String, id: String) -> some View {
        VStack(spacing: 4) {
            MySizesBadge(text: badge, tone: "neutral")
                .frame(minHeight: shortPhone ? 34 : 46)
            Text(word)
                .font(.footnote)
                .foregroundStyle(Theme.softB)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(word), \(badge)")
        .accessibilityIdentifier(id)
    }

    /// A size that needs a measurement she hasn't saved asks in place ("Underwear is sized by your hips." / "Add your
    /// hips ›"), opening Update measurements at its waist and hips (SU-2's way), so no field shows here. It replaces
    /// SU-2's separate row on Home.
    private func askInPlace(_ ask: HomeTabCard.Ask) -> some View {
        Button {
            updatingAtOptional = true
            updating = true
        } label: {
            VStack(alignment: .center, spacing: shortPhone ? 0 : 2) {
                WholeWords(ask.line, alignment: .center)
                    .font(shortPhone ? .footnote : .subheadline)
                    .foregroundStyle(Theme.inkB)
                WholeWords(ask.link + " \u{203A}", alignment: .center)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.sizeB)
            }
            .frame(maxWidth: .infinity, minHeight: shortPhone ? 30 : 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(ask.link)
        .accessibilityValue(ask.line)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("homeAddHips")
    }

    /// Phase 513 (Dan's fit-guides.png, 2026-11-17): the two guides as one row under the jobs, opening a short sheet.
    private var fitGuidesRow: some View {
        Button { showingGuides = true } label: {
            HStack(spacing: 12) {
                Image(systemName: "info.circle")
                    .font(.body.weight(.semibold))
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    .foregroundStyle(Theme.sizeB)
                    .frame(width: shortPhone ? 30 : 36, height: shortPhone ? 30 : 36)
                    .background(Circle().fill(Theme.blush))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    WholeWords(FitGuidesWords.title)
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(Theme.inkB)
                    WholeWords(FitGuidesWords.line)
                        .font(shortPhone ? .caption : .footnote)
                        .foregroundStyle(Theme.softB)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Text("\u{203A}")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.softB)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, shortPhone ? 10 : 12)
            .padding(.vertical, shortPhone ? 5 : 11)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardB(radius: 16)
            .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(FitGuidesWords.title)
        .accessibilityValue(FitGuidesWords.line)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("homeFitGuides")
    }

    // MARK: Her size, centered, with no card (option B, RULEBOOK 497.5)

    /// "Your size / [size] / From your measurements: [...] / It may not be the size you wear now. [?] / Update measurements".
    @ViewBuilder private var sizeBlock: some View {
        VStack(alignment: .center, spacing: shortPhone ? 2 : 4) {
            switch mySizes.state {
            case .ready:
                if let list = mySizes.list, let your = list.your {
                    Text("Your size")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.softB)
                        .accessibilityHidden(true)
                    Text(your.size)
                        .font(Theme.heading(shortPhone ? 40 : 56))
                        .foregroundStyle(Theme.sizeB)
                        .minimumScaleFactor(0.6)
                        .lineLimit(1)
                        .accessibilityLabel("Your size, \(your.size)")
                        .accessibilityIdentifier("homeYourSize")
                    if let measured = list.measured {
                        WholeWords("From your measurements: \(measured)", alignment: .center)
                            .font(shortPhone ? .footnote : .subheadline)
                            .foregroundStyle(Theme.softB)
                            .accessibilityIdentifier("homeMeasured")
                    }
                    HStack(alignment: .center, spacing: 4) {
                        WholeWords(Self.shortLine, alignment: .center)
                            .font(.footnote)
                            .foregroundStyle(Theme.softB)
                            .accessibilityIdentifier("homeShortLine")
                        moreButton
                    }
                    Button { updating = true } label: {
                        WholeWords("Update measurements", alignment: .center)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Theme.sizeB)
                            .frame(minHeight: shortPhone ? 26 : 36)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Update measurements")
                    .accessibilityIdentifier("homeUpdate")
                    addWaistHipsRow
                }
            case .loading:
                ProgressView()
                    .tint(Theme.sizeB)
                    .frame(maxWidth: .infinity, minHeight: 120)
            default:
                Text("Your size")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.softB)
                WholeWords("Add your measurements to see your size", alignment: .center)
                    .font(Theme.heading(24))
                    .foregroundStyle(Theme.sizeB)
                WholeWords("Two numbers from a soft tape measure, once.", alignment: .center)
                    .font(.subheadline)
                    .foregroundStyle(Theme.softB)
                Button { updating = true } label: {
                    WholeWords("Add measurements", alignment: .center)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.sizeB)
                        .frame(minHeight: 36)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Add measurements")
                .accessibilityIdentifier("homeUpdate")
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("homeSizeCard")
    }

    /// Phase 508 (SU-2, RULEBOOK 497.5; Dan's answer 7 to Phase 497's round 3): with the swimUnderwear flag on and
    /// neither waist nor hips saved, one row under "Update measurements": "For swim and underwear sizes, add your waist
    /// and hips." and "Add waist and hips", a link that opens Update measurements at its optional group, not fields here,
    /// so a shopper who only buys bras sees no new field. It goes once either is saved (MySizesModel.optionalFields). On the
    /// smallest iPhone the third job card may be cut by the edge while it shows (round 3).
    @ViewBuilder private var addWaistHipsRow: some View {
        if AppFlags.swimUnderwear, let group = mySizes.optionalFields, !group.anySaved {
            Button {
                updatingAtOptional = true
                updating = true
            } label: {
                VStack(alignment: .center, spacing: shortPhone ? 0 : 2) {
                    WholeWords(Self.addWaistHipsLine, alignment: .center)
                        .font(shortPhone ? .caption : .footnote)
                        .foregroundStyle(Theme.softB)
                    HStack(spacing: 4) {
                        WholeWords(Self.addWaistHipsLink, alignment: .center)
                            .font(shortPhone ? .footnote.weight(.semibold) : .subheadline.weight(.semibold))
                            .foregroundStyle(Theme.sizeB)
                        Text("\u{203A}")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.sizeB)
                            .accessibilityHidden(true)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: shortPhone ? 30 : 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Self.addWaistHipsLink)
            .accessibilityValue(Self.addWaistHipsLine)
            .accessibilityAddTraits(.isButton)
            .accessibilityIdentifier("homeAddWaistHips")
        }
    }

    /// The "?": Phase 460's whole line (or, once she has said what she wears now, hers) and its button, in a popover.
    private var moreButton: some View {
        Button { showingMore = true } label: {
            Image(systemName: "questionmark.circle")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Theme.sizeB)
                .frame(minWidth: 30, minHeight: shortPhone ? 24 : 30)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("More about your size.")
        .accessibilityHint("Opens the full line and Add the size you wear now.")
        .accessibilityIdentifier("homeSizeMore")
        .popover(isPresented: $showingMore) {
            // At the largest text the line and its button can be taller than the screen: then they scroll.
            ViewThatFits(in: .vertical) {
                moreContent
                ScrollView { moreContent }
            }
            .frame(idealWidth: 320, maxWidth: 360, alignment: .leading)
            .presentationCompactAdaptation(.popover)
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("homeSizeMoreView")
        }
    }

    /// The "?"'s popover: Phase 460's line (or hers) and its button.
    private var moreContent: some View {
            VStack(alignment: .leading, spacing: 12) {
                // Phase 460 (Dan, 2026-10-23: "one honest line, not two"): hers once she has said what she wears now.
                WholeWords(mySizes.wearNowLine ?? Self.generalLine)
                    .font(.subheadline)
                    .foregroundStyle(Theme.inkB)
                    .accessibilityIdentifier(mySizes.wearNowLine == nil ? "homeGeneralLine" : "homeWearNowLine")
                Button {
                    showingMore = false
                    // The sheet once the popover has gone (iOS shows one at a time).
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { choosingWearNow = true }
                } label: {
                    WholeWords(WearNow.button(set: mySizes.wearNow != nil))
                        .font(.subheadline.weight(.semibold))
                        .underline()
                        .foregroundStyle(Theme.sizeB)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(WearNow.buttonLabel(set: mySizes.wearNow != nil))
                .accessibilityHint("Optional. It never changes your sizes.")
                .accessibilityIdentifier("homeWearNow")
            }
            .padding(18)
    }

    // MARK: Ways to use it (RULEBOOK 497.5, 497.7)

    private var jobs: some View {
        VStack(alignment: .leading, spacing: shortPhone ? 4 : 10) {
            Text("Ways to use it")
                .font(Theme.heading(shortPhone ? 17 : 20))
                .foregroundStyle(Theme.inkB)
                .accessibilityAddTraits(.isHeader)
            jobCard(title: "Shop online", line: ShopDirectory.shopOnlineLine, symbol: "storefront", tint: Theme.cream, primary: true,
                    hint: "Opens the stores in the Shop tab.", id: "homeStartShopping", action: startShopping)
            // Phase 513 (SU-11, RULEBOOK 512.9): with the swimUnderwear flag on, the scanner reads swim and underwear tags too.
            jobCard(title: "Scan a tag in a store", line: AppFlags.swimUnderwear ? ScanBetaWords.homeLine : "Hold a bra's tag to the camera. See if it's your size.",
                    symbol: "camera.viewfinder", tint: Theme.scanTint, badge: true,
                    hint: AppFlags.swimUnderwear ? ScanBetaWords.homeHint : "Opens the camera to read a bra's tag.", id: "homeScanTag",
                    footer: today.tags.isEmpty ? nil : AnyView(scannedTodayRow)) {
                ScanLauncher.shared.open = true
            }
            jobCard(title: "Your size at each brand", line: ShopDirectory.eachBrandLine, symbol: "tag", tint: Theme.brandTint,
                    hint: nil, id: "homeEveryBrand", action: openMySizes)
        }
    }

    /// Phase 541, Dan's pick for mockup 3 (option C, 2026-12-05): "Scanned today ([n])" on the scan card, with the first
    /// tags she scanned, opening Saved, where they are. Shown only when she has scanned a tag today; it clears at midnight.
    private var scannedTodayRow: some View {
        let first = today.tags.prefix(2).map { "\($0.brand) \($0.tag)" }.joined(separator: ", ") + (today.tags.count > 2 ? "\u{2026}" : "")
        // Phase 464's rule: whole words, never cut at a line limit; at the larger text sizes the tags go under the count.
        let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 8))
        return Button(action: openSaved) {
            HStack(spacing: 8) {
                layout {
                    WholeWords("Scanned today (\(today.tags.count))")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.sizeB)
                    WholeWords(first)
                        .font(.footnote)
                        .foregroundStyle(Theme.softB)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Text("\u{203A}").font(.body.weight(.semibold)).foregroundStyle(Theme.softB).accessibilityHidden(true)
            }
            .padding(.horizontal, shortPhone ? 10 : 12)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Scanned today (\(today.tags.count))")
        .accessibilityValue(first)
        .accessibilityIdentifier("homeScannedToday")
    }

    /// A job: its icon in a circle of its own color, its title, one line, and "›". "Shop online" is the one rose card.
    /// Phase 541 (Dan's mockup 3): the scan card's "Scanned today ([n])" row (`footer`) sits inside the card, under a line:
    /// the card's look is then drawn around both, and the button's own steps aside (JobCardLook, `jobCardInContainer`).
    private func jobCard(title: String, line: String, symbol: String, tint: Color, primary: Bool = false, badge: Bool = false,
                         hint: String?, id: String, footer: AnyView? = nil, action: @escaping () -> Void) -> some View {
        let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
        let card = Button(action: action) {
            layout {
                Image(systemName: symbol)
                    .font(.body.weight(.semibold))
                    // Phase 520 (the 1.1.0 audit, known item 2): inside its circle at every size; at the largest text the
                    // symbol outgrew its 36 pt circle into the card's corner (the iPad's run 2 pictures).
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    .foregroundStyle(tint)
                    .frame(width: shortPhone ? 30 : 36, height: shortPhone ? 30 : 36)
                    .background(Circle().fill(primary ? Theme.cream.opacity(0.18) : tint.opacity(0.14)))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        WholeWords(title)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(primary ? Theme.cream : Theme.inkB)
                        if badge { newBadge }
                    }
                    WholeWords(line)
                        .font(shortPhone ? .caption : .footnote)
                        .foregroundStyle(primary ? Theme.cream : Theme.softB)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Text("\u{203A}")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(primary ? Theme.cream : Theme.softB)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, shortPhone ? 10 : 12)
            .padding(.vertical, shortPhone ? 5 : 11)
            .frame(maxWidth: .infinity, alignment: .leading)
            .modifier(JobCardLook(primary: primary))
            .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityValue(line)
        .accessibilityHint(hint ?? "")
        .accessibilityIdentifier(id)
        return Group {
            if let footer {
                VStack(spacing: 0) {
                    card.environment(\.jobCardInContainer, true)
                    Divider().padding(.horizontal, shortPhone ? 10 : 12)
                    footer
                }
                .modifier(JobCardLook(primary: primary))
            } else {
                card
            }
        }
    }

    /// The NEW badge, until she first opens the scanner (ScanNewBadge).
    @ViewBuilder private var newBadge: some View {
        if ScanNewBadge.shows {
            Text("NEW")
                .font(.caption2.weight(.bold))
                .foregroundStyle(Theme.cream)
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(RoundedRectangle(cornerRadius: 6, style: .continuous).fill(Theme.primaryB))
                .accessibilityHidden(true)
        }
    }

    /// Phase 470: the two guides, side by side at the usual text, one over the other at the accessibility
    /// sizes, with or without her shape. Their titles only (Dan, ANSWERS_470_WORDS). The icons: a question mark
    /// for the question, and the first shape's icon, or hers once she has chosen.
    @ViewBuilder private var guides: some View {
        if large {
            VStack(spacing: 10) {
                fitGuideTile
                secondGuideTile
            }
        } else {
            Grid(horizontalSpacing: 10) {
                GridRow {
                    fitGuideTile
                    secondGuideTile
                }
            }
        }
    }

    @ViewBuilder private var secondGuideTile: some View {
        if let shape = shapes.chosenShape {
            yourShapeTile(shape)
        } else {
            shapeGuideTile
        }
    }

    private var fitGuideTile: some View {
        NavigationLink {
            FitGuideView()
                .toolbar(.visible, for: .navigationBar)
        } label: {
            HomeGuideTile(title: FitGuideWords.title, tight: shortPhone) {
                Image(systemName: "questionmark.circle")
                    .font(.title3)
                    .foregroundStyle(Theme.sizeB)
                    .frame(width: 30, height: 30)
                    .accessibilityHidden(true)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(FitGuideWords.title)
        .accessibilityIdentifier("homeFitGuide")
    }

    private func yourShapeTile(_ shape: ShapeGuideShape) -> some View {
        NavigationLink {
            ShapeGuideView(opensChosen: true)
                .toolbar(.visible, for: .navigationBar)
        } label: {
            HomeGuideTile(title: ShapeGuideWords.yourShape, detail: shape.name, tight: shortPhone) {
                GuideArtView(parts: shape.art, size: 30)
                    .accessibilityHidden(true)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(shape.yourLine)
        .accessibilityIdentifier("homeShapeGuide")
    }

    private var shapeGuideTile: some View {
        NavigationLink {
            ShapeGuideView()
                .toolbar(.visible, for: .navigationBar)
        } label: {
            HomeGuideTile(title: ShapeGuideWords.title, tight: shortPhone) {
                GuideArtView(parts: ShapeGuideWords.shapes[0].art, size: 30)
                    .accessibilityHidden(true)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(ShapeGuideWords.title)
        .accessibilityIdentifier("homeShapeGuide")
    }

    /// Phase 460 (Dan's brief, item 3; the addendum, item 11): more than six months after she
    /// measured, one slim row under her size, in the rose band's look, with a close button.
    /// Dismissed, it stays away six months, or until she updates.
    private func ageLine(_ text: String) -> some View {
        HStack(alignment: .center, spacing: 8) {
            Image(systemName: "ruler")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.cream)
                .accessibilityHidden(true)
            WholeWords(text)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.cream)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityIdentifier("homeAgeLine")
            Button { mySizes.dismissAgeLine() } label: {
                Image(systemName: "xmark")
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(Theme.cream)
                    .frame(minWidth: 44, minHeight: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Dismiss")
            .accessibilityHint("Hides this for six months, or until you update your measurements.")
            .accessibilityIdentifier("homeAgeDismiss")
        }
        .padding(.leading, 14)
        .padding(.trailing, 4)
        .padding(.vertical, 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.band))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("homeAgeRow")
    }

    /// "Your stores": the shelf (StoreShelf), the same as the Shop tab's.
    @ViewBuilder private var stores: some View {
        let favourites = places.favourites
        let recent = places.recent.filter { !places.isFavourite($0) }
        VStack(alignment: .leading, spacing: 10) {
            Text(ShopDirectory.yourStores)
                .font(Theme.heading(20))
                .foregroundStyle(Theme.inkB)
                .accessibilityAddTraits(.isHeader)
            if favourites.isEmpty && recent.isEmpty {
                WholeWords("Star a store in Shop and it waits for you here, with the ones you opened last.")
                    .foregroundStyle(Theme.softB)
                    .accessibilityIdentifier("homeNoStores")
            } else {
                StoreShelf(favourites: favourites, recent: recent, screen: "home",
                           open: openStore,
                           isFavourite: { places.isFavourite($0) },
                           toggle: { places.toggleFavourite($0) })
            }
        }
    }
}

/// Phase 502 (option B): "Shop online" is the one rose card; the other job cards are neutral.
/// Phase 541: a job card's button inside a container that draws the card's look around it and more (the scan card with its
/// "Scanned today" row).
private struct JobCardInContainerKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    fileprivate var jobCardInContainer: Bool {
        get { self[JobCardInContainerKey.self] }
        set { self[JobCardInContainerKey.self] = newValue }
    }
}

private struct JobCardLook: ViewModifier {
    let primary: Bool
    /// Phase 541: the card drawn by its container, not by the button itself.
    @Environment(\.jobCardInContainer) private var plain

    @ViewBuilder func body(content: Content) -> some View {
        if plain {
            content
        } else if primary {
            content
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.primaryB))
        } else {
            content
                .cardB(radius: 16)
        }
    }
}

/// Phase 470: one guide on Home, in the look of Home's store tiles.
private struct HomeGuideTile<Icon: View>: View {
    let title: String
    var detail: String? = nil
    /// On a screen as short as the iPhone SE's, a little less air, so a shape's name on two lines still clears the tab bar.
    var tight = false
    @ViewBuilder let icon: () -> Icon

    var body: some View {
        HStack(spacing: 8) {
            icon()
            VStack(alignment: .leading, spacing: 2) {
                WholeWords(title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.inkB)
                if let detail {
                    WholeWords(detail)
                        .font(.footnote)
                        .foregroundStyle(Theme.softB)
                }
            }
        }
        .frame(maxWidth: .infinity, minHeight: 40, maxHeight: .infinity, alignment: .leading)
        .padding(.leading, 8)
        .padding(.trailing, 10)
        .padding(.vertical, tight ? 6 : 8)
        // Phase 502: option B's neutral card.
        .cardB(radius: 16)
        .contentShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

/// Phase 415: a first-time hint, shown once (ShopPlaces.shows(hint:)): a
/// short line in the rose's colours, an arrow towards what it is about, its
/// one action and "Got it".
struct HintBubble: View {
    enum Arrow { case none, up, down }

    let text: String
    var detail: String? = nil
    var arrow: Arrow = .none
    var action: (label: String, run: () -> Void)? = nil
    let close: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if arrow == .up { pointer(up: true).padding(.leading, 28) }
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "sparkles")
                        .foregroundStyle(Theme.cream)
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 4) {
                        WholeWords(text)
                            .font(.headline)
                            .foregroundStyle(Theme.cream)
                        if let detail {
                            WholeWords(detail)
                                .font(.subheadline)
                                .foregroundStyle(Theme.cream.opacity(0.92))
                        }
                    }
                    Spacer(minLength: 0)
                }
                HStack(spacing: 10) {
                    Spacer(minLength: 0)
                    if let action {
                        Button(action.label, action: action.run)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(Theme.iconRose)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 7)
                            .background(Capsule().fill(Theme.cream))
                            .buttonStyle(.plain)
                    }
                    Button("Got it", action: close)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.cream)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .overlay(Capsule().stroke(Theme.cream.opacity(0.8)))
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("hintGotIt")
                }
            }
            .padding(14)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.iconRose))
            .shadow(color: .black.opacity(0.18), radius: 10, y: 3)
            if arrow == .down { pointer(up: false).padding(.leading, 28) }
        }
        .accessibilityElement(children: .contain)
    }

    private func pointer(up: Bool) -> some View {
        Triangle(up: up)
            .fill(Theme.iconRose)
            .frame(width: 18, height: 9)
            .accessibilityHidden(true)
    }

    private struct Triangle: Shape {
        let up: Bool
        func path(in rect: CGRect) -> Path {
            var path = Path()
            if up {
                path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
                path.addLine(to: CGPoint(x: rect.midX, y: rect.minY))
                path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
            } else {
                path.move(to: CGPoint(x: rect.minX, y: rect.minY))
                path.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
                path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
            }
            path.closeSubpath()
            return path
        }
    }
}

/// Phase 415: the welcome screen, over everything the first time the app
/// opens (RootView): MySizesFormView in its welcome form.
///
/// Phase 460 (Dan's brief, item 1): after her measurements are saved, one more
/// optional step, the size she wears now ("I don't know" moves on); "Not now"
/// skips both.
struct WelcomeView: View {
    @ObservedObject var mySizes: MySizesModel
    let done: () -> Void
    @State private var askingWearNow = false

    var body: some View {
        Group {
            if askingWearNow {
                WearNowFormView(model: mySizes, mode: .welcome, finished: done)
            } else {
                MySizesFormView(model: mySizes, mode: .welcome, finished: {
                    if ShopStorage.shared.hasMeasurements {
                        askingWearNow = true
                    } else {
                        done()
                    }
                })
            }
        }
        .accessibilityIdentifier("welcomeScreen")
    }
}
