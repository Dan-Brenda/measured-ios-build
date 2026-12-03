// Phase 410: the My sizes tab (Dan's decision, 2026-10-09: "In a fitting room
// or a store with bad signal, she should be able to open the app and see her
// size at the brands she shops, without a listing in front of her").
//
// From her saved measurements, her size at every brand Measured Size covers,
// in the calculator's order (the roster's Section 0 first, then A to Z), with
// a search box. "Update measurements" (Phase 415; "Edit measurements" before) at the top. Each row: the brand, her size in its own labels (her own size
// beside it where the label differs, Phase 408's rule), the badge and the
// card's reason. Tapping a brand shows each of its sizes with the full "Why",
// the fit check tip, her sister sizes in its labels and its letter sizes, in
// the card's words. Everything is worked out on the phone (MySizesEngine), and
// nothing leaves it.
//
// Her measurements are the app's own, the ones the Shop tab's card saves, in
// the same file (ShopStorage.shared). Phase 419: and the Safari extension's,
// shared both ways through an App Group, the most recent save winning; deleting
// them here deletes them in Safari too (PHASE419_MEASUREMENT_SHARING_FINDINGS.md).

import Combine
import SwiftUI

@MainActor
final class MySizesModel: ObservableObject {
    enum State: Equatable {
        case loading
        case empty
        case ready
        case failed(String)
    }

    @Published private(set) var state: State = .loading
    @Published private(set) var list: MySizesList?
    /// Her saved measurements, the extension's JSON, or nil.
    @Published private(set) var saved: String?
    /// Phase 460 (Dan's brief, app features, item 1): the size she wears now, as the extension
    /// stores it ({"band":34,"cup":"C"}), or nil; and Home's one honest line about it.
    @Published private(set) var wearNow: String?
    @Published private(set) var wearNowLine: String?
    /// Phase 460 (item 3): Home's quiet line, more than six months after she measured.
    @Published private(set) var ageLine: String?
    /// When she saved the measurements she has (ShopStorage.measuredAt), in milliseconds.
    private(set) var measuredAt: Double?
    /// Phase 502: a brand to open once the list is ready ("Your size at [Brand]" in the Shop tab's search), by its id.
    @Published var pendingBrand: String?
    /// Phase 508 (SU-2): with the swimUnderwear flag on, the form's optional group (waist and hips) and whether either is
    /// saved, which takes Home's row away; nil with the flag off, so nothing new shows.
    @Published private(set) var optionalFields: MySizesOptional?
    /// Phase 513 (SU-10): with the swimUnderwear flag on, My sizes' Swim and Underwear and Home's tab card, worked out
    /// with her list (nil with the flag off, so nothing new shows).
    @Published private(set) var garments: MySizesGarments?
    @Published private(set) var homeCard: HomeTabCard?
    /// Phase 533 (Dan's answer 3, 2026-11-29): the List's chips she picked, by tab ("bras", "swim", "underwear"). Never kept:
    /// they reset each visit, when she leaves My sizes (RootView).
    @Published var picked: [String: MySizesPicked] = [:]

    private let storage: ShopStorage

    /// Whether the tab has been opened: until then nothing is worked out, so
    /// launching the app on another tab (or a Shop tab test) costs nothing.
    private var active = false

    init() {
        storage = ShopStorage.shared
    }

    /// Phase 502: My sizes, at a brand (its page opens once her list is worked out).
    func show(brand id: String) {
        pendingBrand = id
    }

    /// The tab appeared: work its list out, the first time.
    func open() {
        active = true
        reload()
    }

    /// Reads her measurements and works out every brand again when they changed.
    func reload() {
        guard active else { return }
        refreshNotes()
        refreshOptional()
        let stored = storage.get("local", ["measurements"])["measurements"]
        // The same measurements, already shown or being worked out: nothing to do.
        if stored != nil && stored == saved && (list != nil || state == .loading) { return }
        saved = stored
        guard let current = stored else {
            list = nil
            garments = nil
            homeCard = nil
            state = .empty
            return
        }
        // New measurements: the old list goes at once, not after the new one is worked out.
        list = nil
        garments = nil
        homeCard = nil
        state = .loading
        Task {
            let answer = await MySizesEngine.shared.list(saved: current)
            // Phase 513: the swim and underwear sizes too (the flag on only), so Home's tab card shows with her size.
            let garmentAnswer = await MySizesEngine.shared.garments(saved: current)
            let card = await MySizesEngine.shared.homeCard(saved: current)
            guard current == saved else { return }
            if let answer, answer.ok {
                list = answer
                garments = garmentAnswer
                homeCard = card
                state = .ready
            } else if answer?.ok == false {
                // Saved measurements the form would refuse: ask for them again.
                list = nil
                state = .empty
            } else {
                list = nil
                state = .failed(await MySizesEngine.shared.problem() ?? "unknown")
            }
        }
    }

    /// Phase 508 (SU-2): with the swimUnderwear flag on, the form's optional group, and whether either is saved.
    func refreshOptional() {
        guard AppFlags.swimUnderwear else {
            optionalFields = nil
            return
        }
        let current = storage.get("local", ["measurements"])["measurements"]
        Task {
            let answer = await MySizesEngine.shared.optionalGroup(saved: current)
            // Changed again while this was worked out: the newer call sets it.
            guard current == storage.get("local", ["measurements"])["measurements"] else { return }
            optionalFields = answer
        }
    }

    /// Saves what she typed, checked as the extension checks it; the message where it is refused. Phase 508:
    /// `optionalBoxes`, the optional boxes (the flag on); nil, exactly as before.
    func save(underbust: String, bust: String, unit: String, optionalBoxes: [String: String]? = nil) async -> String? {
        let entry = await MySizesEngine.shared.entry(underbust: underbust, bust: bust, unit: unit, optionalBoxes: optionalBoxes)
        guard var measurements = entry.saved else { return entry.message }
        // Phase 520 (the 1.1.0 audit, F6.12): with no boxes for them (the flag off: a bra-only build after 1.1.0), her saved
        // waist and hips are kept, here and so in Safari; they were dropped with nothing said.
        if optionalBoxes == nil, let previous = storage.get("local", ["measurements"])["measurements"] {
            measurements = MySizesModel.keepingOptional(measurements, previous: previous)
        }
        // New measurements are a fresh calculation, so a size chosen against the
        // old ones goes, as the extension's form does (popup.js clearAllSizeOverrides()).
        storage.remove("session", ["measuredSizeOverrides"])
        storage.set("local", ["measurements": measurements])
        reload()
        return nil
    }

    /// Phase 520 (the 1.1.0 audit, F6.12): the new record with each optional measurement it lacks taken from the record
    /// saved before (cleaned as the shared record is, SharedMessages.clean()), its centimetre twin only where both are in
    /// centimetres: src/measurementValidation.js keptOptionalMeasurements(), the popup's rule. Nothing saved before, or
    /// nothing optional in it: the new record as it is.
    static func keepingOptional(_ measurements: String, previous: String) -> String {
        guard let old = SharedMessages.clean(json: previous),
              var next = try? JSONSerialization.jsonObject(with: Data(measurements.utf8)) as? [String: Any] else { return measurements }
        var changed = false
        for field in SharedMessages.optionalKeys {
            guard next[field.key] == nil, let value = old[field.key] else { continue }
            next[field.key] = value
            changed = true
            if next["unit"] as? String == "cm", old["unit"] as? String == "cm", let cm = old[field.cm] { next[field.cm] = cm }
        }
        guard changed, let data = try? JSONSerialization.data(withJSONObject: next, options: [.sortedKeys]),
              let text = String(data: data, encoding: .utf8) else { return measurements }
        return text
    }

    // MARK: Phase 460: the size she wears now, and when she measured

    /// The size she wears now and when she measured, read again, and Home's two lines with them.
    func refreshNotes() {
        let worn = storage.get("local", [ShopStorage.wearNowKey])[ShopStorage.wearNowKey]
        let current = storage.get("local", ["measurements"])["measurements"]
        let at = MySizesModel.measuredAt(storage: storage, places: ShopPlaces.shared)
        // No save time kept: `at` is this version's first launch, a stand-in (the 1.0.5 release).
        let unknown = storage.measuredAt == nil
        let dismissed = ShopPlaces.shared.ageLineDismissedAt
        wearNow = worn
        measuredAt = at
        guard let current else {
            wearNowLine = nil
            ageLine = nil
            return
        }
        Task {
            var line: String? = nil
            if let worn { line = await MySizesEngine.shared.wearNowLine(saved: current, worn: worn) }
            var age: String? = nil
            if let at { age = await MySizesEngine.shared.ageLine(measuredAt: at, dismissedFor: dismissed, now: SharedMeasurements.now, unknown: unknown) }
            // Changed again while these were worked out: the newer call sets them.
            guard worn == wearNow, at == measuredAt else { return }
            wearNowLine = line
            ageLine = age
        }
    }

    /// She chose the size she wears now (US band and cup), kept beside her measurements.
    func setWearNow(band: Int, cup: String) {
        storage.set("local", [ShopStorage.wearNowKey: "{\"band\":\(band),\"cup\":\"\(cup)\"}"])
        refreshNotes()
    }

    /// "I don't know", or "Remove": no size she wears now, and Home's general line again.
    func clearWearNow() {
        storage.remove("local", [ShopStorage.wearNowKey])
        refreshNotes()
    }

    /// The size she wears now, as its band and cup, for the form.
    var wearNowParts: (band: Int, cup: String)? {
        guard let text = wearNow, let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
              let band = (object["band"] as? NSNumber)?.intValue, let cup = object["cup"] as? String,
              WearNow.bands.contains(band), WearNow.cups.contains(cup) else { return nil }
        return (band, cup)
    }

    /// She dismissed "Measured in ...": away six months, or until she updates.
    func dismissAgeLine() {
        ShopPlaces.shared.dismissAgeLine()
        ageLine = nil
    }

    /// When she measured: the time of her last save (here or in Safari), or, for measurements saved before
    /// anyone kept one, when this version first opened (the addendum, item 8); nil with none saved.
    static func measuredAt(storage: ShopStorage, places: ShopPlaces) -> Double? {
        guard storage.hasMeasurements else { return nil }
        return storage.measuredAt ?? places.firstLaunchAt
    }

    /// Phase 533: a new visit to My sizes, or "Clear filters" on every tab: no chip picked.
    func clearFilters() {
        picked = [:]
    }

    /// "Delete my saved data": everything the app keeps, as the card's button deletes it.
    func deleteAll() {
        storage.clear("local")
        storage.clear("session")
        reload()
    }
}

struct MySizesView: View {
    @ObservedObject var model: MySizesModel
    /// Phase 470 (Dan's addendum): shown, never sized from.
    @ObservedObject private var shapes = ShapeGuideModel.shared
    @State private var query = ""
    @State private var editing = false
    @State private var opened: MySizesRow?
    /// Phase 459: the folded brands that don't make her size, closed until she opens them. Phase 523, Stage 2 (D): the
    /// refusals line, "Brands without your size ([n])", closed until she opens it, on each tab.
    @State private var showsNotMade = false
    /// Phase 523, Stage 2 (D): the cards whose every brand she opened with "+[n] more", by tab, section and size; and the
    /// tabs whose refusals line she opened (each tab its own).
    @State private var expandedCards: Set<String> = []
    @State private var openRefusals: Set<String> = []
    /// Phase 460: Share my sizes, and the size she wears now, in sheets.
    @State private var sharing = false
    @State private var choosingWearNow = false
    /// Phase 513 (SU-10, RULEBOOK 497.11): with the swimUnderwear flag on, Bras, Swim or Underwear.
    @State private var category = "bras"
    /// Run 1 (the largest text, iPhone): three across, "Underwear" was cut short, so at the accessibility sizes the three stack.
    @Environment(\.dynamicTypeSize) private var typeSize
    /// Phase 513: Update measurements opened from "Add waist and hips", at its optional group.
    @State private var editingAtOptional = false
    /// Phase 533 (Dan's answers, 2026-11-29): the view and the sort she chose last, kept with her other choices.
    @ObservedObject private var places = ShopPlaces.shared
    /// The List the engine gave for the tab, the chips and the sort shown (answers.js mySizesListView()).
    @State private var listAnswer: MySizesListAnswer?
    /// The sort's four choices, open under its button.
    @State private var sortOpen = false

    /// Phase 513 (RULEBOOK 512.12): the heading over her sizes from her measurements, in Swim and Underwear.
    static let measuredSizesHeading = "Your Measured Sizes"

    var body: some View {
        content
            .background(Theme.page)
            .navigationTitle("My sizes")
            .navigationDestination(item: $opened) { row in
                MySizesBrandView(row: row, model: model)
            }
            .sheet(isPresented: $editing) {
                MySizesFormView(model: model)
            }
            .sheet(isPresented: $editingAtOptional) {
                MySizesFormView(model: model, startAtOptional: true)
            }
            .sheet(isPresented: $sharing) {
                MySizesShareView(model: model, rows: (model.list?.brands ?? []).filter(MySizesShareView.canShare),
                                 preselected: MySizesShareView.favouriteBrands(model.list?.brands ?? []))
            }
            .sheet(isPresented: $choosingWearNow) {
                WearNowFormView(model: model)
            }
            .onAppear {
                model.open()
                openPending()
            }
            .onReceive(NotificationCenter.default.publisher(for: ShopStorage.didChange)) { _ in
                model.reload()
            }
            // Phase 502: the brand the Shop tab's search asked for, once her list is there.
            .onChange(of: model.pendingBrand) { _, _ in openPending() }
            .onChange(of: model.state) { _, _ in openPending() }
            #if DEBUG
            // Phase 419: the UI tests' stand-in for Safari's extension (SharingProbe.swift), only with -sharingProbe.
            .toolbar {
                if AppTestLaunch.sharingProbe {
                    ToolbarItem(placement: .topBarLeading) {
                        Button("Safari") { NotificationCenter.default.post(name: SharingProbe.openRequest, object: nil) }
                            .accessibilityIdentifier("sharingProbeOpen")
                    }
                }
            }
            #endif
    }

    /// Phase 502: opens the brand the Shop tab's search asked for, when her list holds it.
    private func openPending() {
        guard let id = model.pendingBrand, model.state == .ready, let row = model.list?.brands?.first(where: { $0.id == id }) else { return }
        model.pendingBrand = nil
        // Run 1 (43706275384): set while the tab was still appearing, the push was dropped; a second later it takes, and
        // once more a second after that if it still hasn't.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            opened = row
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { if opened == nil { opened = row } }
        }
    }

    @ViewBuilder private var content: some View {
        switch model.state {
        case .loading:
            ProgressView("Working out your sizes")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .empty:
            emptyView
        case .failed(let problem):
            VStack(spacing: 12) {
                WholeWords("Your sizes couldn't be worked out. Close the app and open it again.")
                    .foregroundStyle(Theme.ink)
                Text(problem)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
            }
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .ready:
            if let list = model.list {
                listView(list)
            }
        }
    }

    /// Phase 412 (Dan's decision, 2026-10-09: measurements asked for only when
    /// needed, in one short screen): with nothing saved, My sizes is that
    /// screen, the two boxes and "How do I measure?", in the tab itself.
    private var emptyView: some View {
        MySizesFormView(model: model, inline: true)
    }

    private func matches(_ rows: [MySizesRow]) -> [MySizesRow] {
        let wanted = query.trimmingCharacters(in: .whitespaces).lowercased()
        return wanted.isEmpty ? rows : rows.filter { $0.search.contains(wanted) }
    }

    private func listView(_ list: MySizesList) -> some View {
        let rows = matches(list.brands ?? [])
        let searching = !query.trimmingCharacters(in: .whitespaces).isEmpty
        // Phase 459 (Dan's brief, item 4): the brands that make her size first, the rest
        // folded under "Not made in your size (N)", one short line each. The app has no
        // favorite brands (its favorites are stores), so none come before them. While she
        // searches, every brand that matches is listed, the ones that make her size first.
        let made = rows.filter { $0.isMade }
        let notMade = rows.filter { !$0.isMade }
        return ScrollViewReader { proxy in
            List {
                // Phase 513 (SU-10, RULEBOOK 497.11): with the swimUnderwear flag on, Bras, Swim and Underwear at the top.
                if AppFlags.swimUnderwear, model.garments?.ok == true {
                    Section {
                        categoryPicker
                    }
                    .listRowBackground(Color.clear)
                }
                if AppFlags.swimUnderwear, category != "bras", let garments = model.garments, garments.ok {
                    // Phase 533: her sizes, the switch (and on the List its sort and chips), then the brands: the cards, or the List.
                    MySizesGarmentSections(garments: garments, category: category, query: query, expanded: $expandedCards,
                                           refusalsOpen: $openRefusals, showsBrands: false) { editingAtOptional = true }
                    viewSwitch
                    if listOn {
                        listSections(list)
                    } else {
                        MySizesGarmentSections(garments: garments, category: category, query: query, expanded: $expandedCards,
                                               refusalsOpen: $openRefusals, showsUsual: false) { editingAtOptional = true }
                    }
                } else {
                    braSections(list, rows: rows, made: made, notMade: notMade, searching: searching)
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            // Phase 533: the List, worked out again whenever what it shows changes (the tab, a chip, the sort, her search).
            .task(id: listKey) { await loadList() }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Find a brand")
            .onChange(of: query) { _, _ in
                // Phase 520 (Dan's answer 3, 2026-11-24): at the accessibility sizes the picker and the heading above the
                // results filled the space above the keyboard, so the brand she typed started under it; as she types, the
                // first result is scrolled to the top (once the list has drawn it).
                guard typeSize.isAccessibilitySize, let first = firstResultID(list) else { return }
                DispatchQueue.main.async { proxy.scrollTo(first, anchor: .top) }
            }
        }
    }

    /// Phase 520: the first row a search draws, by its id: bras, the brands that make her size first (braSections); swim
    /// or underwear, that list's own order (MySizesGarmentSections). Nil when she isn't searching.
    private func firstResultID(_ list: MySizesList) -> String? {
        let wanted = query.trimmingCharacters(in: .whitespaces).lowercased()
        guard !wanted.isEmpty else { return nil }
        // Phase 533: on the List, its first row.
        if listOn { return listAnswer?.tab == category ? listAnswer?.rows?.first?.id : nil }
        if AppFlags.swimUnderwear, category != "bras", let garments = model.garments, garments.ok {
            let all = (category == "swim" ? garments.swim : garments.underwear) ?? []
            return all.first { $0.search.contains(wanted) }?.id
        }
        let rows = matches(list.brands ?? [])
        return (rows.filter { $0.isMade } + rows.filter { !$0.isMade }).first?.id
    }

    /// Phase 513: Bras, Swim and Underwear, a control of the app's own, the picked one in rose.
    private var categoryPicker: some View {
        let keys = ["bras", "swim", "underwear"]
        let names = [MySizesGarmentWords.bras, MySizesGarmentWords.swim, MySizesGarmentWords.underwear]
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 2)) : AnyLayout(HStackLayout(spacing: 2))
        return layout {
            ForEach(Array(keys.indices), id: \.self) { index in
                let key = keys[index]
                let name = names[index]
                let picked = category == key
                Button { category = key } label: {
                    // Phase 523 (Shop option 1, Dan's pick of 2026-11-27): each with its garment, as Shop draws it.
                    HStack(spacing: 6) {
                        ShopGarmentIcon(garment: key, size: 16, color: picked ? Theme.cream : Theme.ink)
                        Text(name)
                            .font(.subheadline.weight(picked ? .semibold : .regular))
                            .foregroundStyle(picked ? Theme.cream : Theme.ink)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                    }
                        .frame(maxWidth: .infinity, minHeight: 36)
                        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(picked ? Theme.iconRose : Color.clear))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(name)
                .accessibilityAddTraits(picked ? [.isButton, .isSelected] : .isButton)
                .accessibilityIdentifier("mySizesCategory-\(key)")
            }
        }
        .padding(2)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.blushLine))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("mySizesCategories")
    }

    /// Her bra sizes, as before Phase 513: her size, the two guides, each brand, and the brands not made in her size.
    @ViewBuilder private func braSections(_ list: MySizesList, rows: [MySizesRow], made: [MySizesRow], notMade: [MySizesRow], searching: Bool) -> some View {
            // While she searches, the brands she is looking for come first: at
            // the largest text sizes her size alone fills an iPhone above the
            // keyboard, and the brand she typed sat a screen below it.
            if !searching {
                Section {
                    header(list)
                }
                // Phase 523, Stage 2 (D, as drawn): her size in the colored card, with the swimUnderwear flag on (off, as before).
                .listRowBackground(AppFlags.swimUnderwear ? Theme.blush : nil)
            }
            // Phase 470 (Dan's answers, 2026-11-04): the two guides, above the brand list, in their own section.
            if !searching {
                Section {
                    NavigationLink {
                        FitGuideView()
                    } label: {
                        WholeWords(FitGuideWords.title)
                            .font(.headline)
                            .foregroundStyle(Theme.ink)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(FitGuideWords.title)
                    .accessibilityAddTraits(.isButton)
                    .accessibilityIdentifier("mySizesFitGuide")
                    NavigationLink {
                        ShapeGuideView(opensChosen: shapes.chosen != nil)
                    } label: {
                        if let shape = shapes.chosenShape {
                            ShapeSummaryLabel(shape: shape)
                        } else {
                            WholeWords(ShapeGuideWords.title)
                                .font(.headline)
                                .foregroundStyle(Theme.ink)
                        }
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(shapes.chosenShape?.spoken ?? ShapeGuideWords.title)
                    .accessibilityAddTraits(.isButton)
                    .accessibilityIdentifier("mySizesShapeGuide")
                }
            }
            // Phase 533: the switch, between her size and the brands (the swimUnderwear flag on), and the List in place
            // of the cards when she picked it.
            viewSwitch
            // Phase 523, Stage 2 (D; Dan, 2026-11-27): not searching, the brands grouped by the size each gives her, one
            // card per size, and every refusal in one line at the bottom. Searching, each brand that matches its own row.
            // With the swimUnderwear flag on, as everything new in 1.1.0's My sizes; off, the list as before.
            if listOn {
                listSections(list)
            } else if AppFlags.swimUnderwear, !searching, let groups = list.groups {
                MySizesGroupedSections(groups: groups, tab: "bras", open: { id in
                    if let row = list.brands?.first(where: { $0.id == id }) { opened = row }
                }, expanded: $expandedCards, refusalsOpen: $openRefusals)
            } else {
                braList(list, rows: rows, made: made, notMade: notMade, searching: searching)
            }
    }

    /// Before Phase 523's Stage 2, and while she searches: each brand its own row, the brands that make her size first.
    @ViewBuilder private func braList(_ list: MySizesList, rows: [MySizesRow], made: [MySizesRow], notMade: [MySizesRow], searching: Bool) -> some View {
            Section {
                ForEach(searching ? made + notMade : made) { row in
                    rowButton(row)
                }
                if rows.isEmpty {
                    WholeWords("No brand here matches \"\(query.trimmingCharacters(in: .whitespaces))\".")
                        .foregroundStyle(Theme.soft)
                        .accessibilityIdentifier("mySizesNoMatch")
                }
            } header: {
                WholeWords("In each brand's own labels")
            } footer: {
                if let count = list.count {
                    WholeWords(count)
                }
            }
            if !searching && !notMade.isEmpty {
                Section {
                    DisclosureGroup(isExpanded: $showsNotMade) {
                        ForEach(notMade) { row in
                            rowButton(row)
                        }
                    } label: {
                        // Phase 461 (build 98's run): on the title only. Set on the whole group, SwiftUI passed it down
                        // to every row inside, so no brand row in the fold kept its own "mySizesRow-<id>".
                        WholeWords(list.notMadeTitle ?? "Not made in your size (\(notMade.count))")
                            .font(.headline)
                            .foregroundStyle(Theme.ink)
                            .accessibilityIdentifier("mySizesNotMade")
                    }
                    .tint(Theme.rose)
                }
            }
    }

    /// One brand's row: one element for VoiceOver and the UI tests, the row's words,
    /// read in the order they are shown, and a button.
    private func rowButton(_ row: MySizesRow) -> some View {
        Button {
            opened = row
        } label: {
            MySizesRowView(row: row)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.accessibility)
        .accessibilityHint("Shows why, and your sister sizes.")
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("mySizesRow-\(row.id)")
    }

    // MARK: Phase 533, Stage 2 (Dan's answers of 2026-11-29): "Cards / List", the List's chips and sort

    /// The List is on: the swimUnderwear flag on, her lists worked out, and she picked it (Cards until she does).
    private var listOn: Bool {
        AppFlags.swimUnderwear && model.garments?.ok == true && places.mySizesView == "list"
    }

    private var pickedHere: MySizesPicked { model.picked[category] ?? MySizesPicked() }

    /// Everything the List shows depends on; a change works it out again.
    private struct ListKey: Equatable {
        let saved: String?
        let tab: String
        let picked: MySizesPicked
        let sort: String
        let query: String
        let on: Bool
    }

    private var listKey: ListKey {
        ListKey(saved: model.saved, tab: category, picked: pickedHere, sort: places.mySizesSort, query: query, on: listOn)
    }

    private func loadList() async {
        let key = listKey
        guard key.on, let saved = key.saved else { return }
        let answer = await MySizesEngine.shared.listView(saved: saved, tab: key.tab, picked: key.picked, sort: key.sort, query: key.query)
        guard !Task.isCancelled, key == listKey else { return }
        listAnswer = answer
        // A size chip the piece picked doesn't have went with it (the engine's rule): what she picked follows.
        if let normal = answer?.picked, normal != key.picked { model.picked[key.tab] = normal }
    }

    /// The List's answer for the tab shown (nil while the first is worked out).
    private var shownAnswer: MySizesListAnswer? {
        guard let answer = listAnswer, answer.ok, answer.tab == category else { return nil }
        return answer
    }

    private func setPicked(_ change: (inout MySizesPicked) -> Void) {
        var next = pickedHere
        change(&next)
        model.picked[category] = next
    }

    private func toggle(_ chip: MySizesListChip) {
        setPicked { p in
            switch chip.group {
            case "rating":
                if let at = p.ratings.firstIndex(of: chip.key) { p.ratings.remove(at: at) } else { p.ratings.append(chip.key) }
            case "has":
                p.has = p.has == chip.key ? nil : chip.key
            case "piece":
                p.piece = p.piece == chip.key ? nil : chip.key
            default:
                if let at = p.sizes.firstIndex(of: chip.key) { p.sizes.remove(at: at) } else { p.sizes.append(chip.key) }
            }
        }
    }

    /// "Cards" and "List", a control of the app's own, the picked one in rose (as Bras, Swim and Underwear); on the List,
    /// the sort beside it (under it at the accessibility sizes) and the chips under both.
    @ViewBuilder private var viewSwitch: some View {
        if AppFlags.swimUnderwear, model.garments?.ok == true {
            Section {
                let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
                    : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
                layout {
                    viewButtons
                    if listOn { sortButton }
                }
                if listOn && sortOpen { sortChoices }
                if listOn, let answer = shownAnswer, let chips = answer.chips {
                    // Each line keyed by its place, not its chips: keyed by the chips (which change when one is picked), a
                    // line was drawn anew on every tap and its sideways scroll went back to the start (the pre-run review).
                    let lines = [chips.pieces, chips.ratings + chips.has, chips.sizes].filter { !$0.isEmpty }
                    ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                        chipLine(line)
                    }
                    if let count = answer.count {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            WholeWords(count)
                                .font(.footnote)
                                .foregroundStyle(Theme.soft)
                                .accessibilityIdentifier("mySizesListCount")
                            Spacer(minLength: 8)
                            if answer.filtered == true { clearButton(answer.clear ?? MySizesListWords.clear, filled: false) }
                        }
                    }
                }
            }
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
        }
    }

    private var viewButtons: some View {
        HStack(spacing: 2) {
            ForEach(ShopPlaces.mySizesViews, id: \.self) { key in
                let word = key == "list" ? MySizesListWords.list : MySizesListWords.cards
                let picked = places.mySizesView == key
                Button {
                    places.pickMySizesView(key)
                    if key == "cards" { sortOpen = false }
                } label: {
                    Text(word)
                        .font(.subheadline.weight(picked ? .semibold : .regular))
                        .foregroundStyle(picked ? Theme.cream : Theme.ink)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .padding(.horizontal, 14)
                        .frame(minWidth: 72, minHeight: 36)
                        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(picked ? Theme.iconRose : Color.clear))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(word)
                .accessibilityAddTraits(picked ? [.isButton, .isSelected] : .isButton)
                .accessibilityIdentifier("mySizesView-\(key)")
            }
        }
        .padding(2)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.blushLine))
        .fixedSize()
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("mySizesViews")
    }

    /// "Sort: [the sort]": opens the four sorts under it.
    private var sortButton: some View {
        let label = shownAnswer?.sortButton ?? MySizesListWords.sortButton(MySizesListWords.sortName(places.mySizesSort))
        return Button {
            sortOpen.toggle()
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "arrow.up.arrow.down")
                    .font(.footnote.weight(.semibold))
                    .accessibilityHidden(true)
                WholeWords(label)
                    .font(.subheadline.weight(.semibold))
                Image(systemName: sortOpen ? "chevron.up" : "chevron.down")
                    .font(.caption.weight(.semibold))
                    .accessibilityHidden(true)
            }
            .foregroundStyle(Theme.rose)
            .frame(minHeight: 36)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("mySizesSort")
    }

    /// The four sorts, the one picked with its check.
    private var sortChoices: some View {
        let options = shownAnswer?.sorts ?? ShopPlaces.mySizesSorts.map {
            MySizesListSort(key: $0, label: MySizesListWords.sortName($0), on: $0 == places.mySizesSort)
        }
        return VStack(alignment: .leading, spacing: 0) {
            ForEach(options, id: \.key) { option in
                Button {
                    places.pickMySizesSort(option.key)
                    sortOpen = false
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "checkmark")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.rose)
                            .opacity(option.on ? 1 : 0)
                            .accessibilityHidden(true)
                        WholeWords(option.label)
                            .font(.body)
                            .foregroundStyle(Theme.ink)
                        Spacer(minLength: 0)
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(option.label)
                .accessibilityAddTraits(option.on ? [.isButton, .isSelected] : .isButton)
                .accessibilityIdentifier("mySizesSortOption-\(option.key)")
            }
        }
        .padding(.horizontal, 12)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.blushLine))
    }

    /// One line of chips, scrolling sideways.
    private func chipLine(_ line: [MySizesListChip]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(line, id: \.self) { chip in chipButton(chip) }
            }
            .padding(.vertical, 2)
        }
        .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 0))
    }

    private func chipButton(_ chip: MySizesListChip) -> some View {
        Button { toggle(chip) } label: {
            HStack(spacing: 4) {
                if chip.on {
                    Image(systemName: "checkmark")
                        .font(.caption.weight(.bold))
                        .accessibilityHidden(true)
                }
                Text(chip.label)
                    .font(.footnote.weight(chip.on ? .semibold : .regular))
                    .lineLimit(1)
                    .fixedSize()
            }
            .foregroundStyle(chip.on ? Theme.cream : Theme.ink)
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(Capsule().fill(chip.on ? Theme.iconRose : Theme.panel))
            .overlay(Capsule().stroke(chip.on ? Color.clear : Theme.blushLine))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(chip.label)
        .accessibilityAddTraits(chip.on ? [.isButton, .isSelected] : .isButton)
        .accessibilityIdentifier("mySizesChip-\(chip.group)-\(chip.key)")
    }

    /// "Clear filters": over the List (a link in the rose), or the button when nothing passes.
    private func clearButton(_ word: String, filled: Bool) -> some View {
        Button {
            model.picked[category] = MySizesPicked()
        } label: {
            WholeWords(word)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(filled ? Theme.cream : Theme.rose)
                .padding(.horizontal, filled ? 16 : 0)
                .frame(minHeight: filled ? 44 : 32)
                .background(Capsule().fill(filled ? Theme.iconRose : Color.clear))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(word)
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("mySizesClearFilters")
    }

    /// The List: one row per brand that passes, or "No brands match".
    @ViewBuilder private func listSections(_ list: MySizesList) -> some View {
        if let answer = shownAnswer {
            if let empty = answer.empty {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        WholeWords(empty.title)
                            .font(.title3.weight(.bold))
                            .foregroundStyle(Theme.ink)
                            .accessibilityIdentifier("mySizesNoMatchesTitle")
                        if let line = empty.line {
                            WholeWords(line)
                                .font(.subheadline)
                                .foregroundStyle(Theme.soft)
                                .accessibilityIdentifier("mySizesNoMatchesLine")
                        }
                        if let button = empty.button {
                            clearButton(button, filled: true)
                                .padding(.top, 4)
                        }
                    }
                    .padding(.vertical, 8)
                    .accessibilityElement(children: .contain)
                    .accessibilityIdentifier("mySizesNoMatches")
                }
            } else {
                Section {
                    ForEach(answer.rows ?? []) { row in listRow(row, list) }
                }
            }
        } else {
            Section {
                ProgressView()
                    .frame(maxWidth: .infinity)
            }
            .listRowBackground(Color.clear)
        }
    }

    @ViewBuilder private func listRow(_ row: MySizesListRow, _ list: MySizesList) -> some View {
        let tab = category
        if row.opens, let brand = list.brands?.first(where: { $0.id == row.id }) {
            Button { opened = brand } label: {
                HStack(spacing: 8) {
                    MySizesListRowView(row: row)
                    Image(systemName: "chevron.forward")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(row.accessibility)
            .accessibilityHint("Shows why, and your sister sizes.")
            .accessibilityAddTraits(.isButton)
            .accessibilityIdentifier("mySizesListRow-\(tab)-\(row.id)")
        } else {
            MySizesListRowView(row: row)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(row.accessibility)
                .accessibilityIdentifier("mySizesListRow-\(tab)-\(row.id)")
        }
    }

    private func header(_ list: MySizesList) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let your = list.your {
                // Phase 523 (Shop option 1, Dan's pick of 2026-11-27; the swimUnderwear flag on): the bra's drawing beside her
                // size, in the rose, as Shop draws it.
                HStack(alignment: .center, spacing: 12) {
                    if AppFlags.swimUnderwear {
                        ShopGarmentIcon(garment: "bras", size: 34, color: Theme.rose)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Your size")
                            .font(.subheadline)
                            .foregroundStyle(Theme.soft)
                            .accessibilityHidden(true)
                        Text(your.size)
                            .font(Theme.heading(40))
                            .foregroundStyle(Theme.rose)
                            .accessibilityLabel("Your size, \(your.size)")
                            .accessibilityIdentifier("mySizesYourSize")
                    }
                }
                if let note = your.note {
                    WholeWords(note)
                        .font(.subheadline)
                        .foregroundStyle(Theme.soft)
                }
            }
            if let measured = list.measured {
                WholeWords(measured)
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
                    .accessibilityIdentifier("mySizesMeasured")
            }
            // Phase 464 (Dan's brief, item 3): one over the other, each the full width, in Home's look
            // (they were two bordered buttons of different widths, some labels on two lines).
            VStack(spacing: 10) { headerButtons }
            // Phase 460 (Dan's brief, item 1): the size she wears now, beside her size here too.
            if let line = model.wearNowLine {
                WholeWords(line)
                    .font(.subheadline)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("mySizesWearNowLine")
            }
            Button { choosingWearNow = true } label: {
                WholeWords(WearNow.button(set: model.wearNow != nil))
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.rose)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(WearNow.buttonLabel(set: model.wearNow != nil))
            .accessibilityHint("Optional. It never changes your sizes.")
            .accessibilityIdentifier("mySizesWearNow")
            if let general = list.general {
                WholeWords(general)
                    .font(.footnote)
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("mySizesGeneral")
            }
        }
        .padding(.vertical, 6)
    }

    /// Update measurements, and Phase 460's Share my sizes. Phase 464 (item 3): full width and equal.
    @ViewBuilder private var headerButtons: some View {
        Button {
            editing = true
        } label: {
            WideButtonLabel(title: "Update measurements", symbol: "ruler")
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Update measurements")
        .accessibilityIdentifier("mySizesEdit")
        Button {
            sharing = true
        } label: {
            WideButtonLabel(title: "Share my sizes", symbol: "square.and.arrow.up")
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Share my sizes")
        .accessibilityHint("Choose brands, then share your sizes as text. Never your measurements.")
        .accessibilityIdentifier("mySizesShare")
    }
}

/// One brand in the list: its name, then each of its sizes with the badge and the reason.
struct MySizesRowView: View {
    let row: MySizesRow

    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            VStack(alignment: .leading, spacing: 6) {
                // Phase 523, Stage 2 (D, as drawn): the brand's letter tile beside its name (the flag on).
                HStack(spacing: 10) {
                    if AppFlags.swimUnderwear {
                        MySizesBrandTile(id: row.id, name: row.name)
                    }
                    WholeWords(row.name)
                        .font(.headline)
                        .foregroundStyle(Theme.ink)
                }
                if row.isMade {
                    // Phase 459 (Dan's brief: no hard length cap or truncation): every line wraps
                    // in full; a refusal on a row says one short line, its "Why" on the brand's page.
                    ForEach(Array(row.cells.enumerated()), id: \.offset) { index, cell in
                        MySizesCellView(cell: cell, prominent: index == 0 && row.bandCup != nil)
                    }
                } else if let short = row.short {
                    // Phase 459 (Dan's brief, item 4): folded away, one short line.
                    WholeWords(short)
                        .font(.footnote)
                        .foregroundStyle(Theme.soft)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.forward")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Theme.muted)
                .accessibilityHidden(true)
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
    }
}

// MARK: Phase 533, Stage 2 (Dan's answers of 2026-11-29): the List's rows and words

/// The words the view says before the engine's answer comes (the switch, the sort's button); the rest come with it
/// (answers.js MY_LIST_WORDS). Dan's, 2026-11-29, word for word (RULEBOOK V1 to V18).
enum MySizesListWords {
    static let cards = "Cards"
    static let list = "List"
    static let popular = "Popular"
    static let size = "Size"
    static let az = "A to Z"
    static let rating = "Rating"
    static let clear = "Clear filters"
    static func sortButton(_ sort: String) -> String { "Sort: \(sort)" }

    static func sortName(_ key: String) -> String {
        switch key {
        case "size": return size
        case "az": return az
        case "rating": return rating
        default: return popular
        }
    }
}

/// One brand on the List: its letter tile and name (the line under it: a bra brand's other size, or a refusal's short
/// line), then its size large in the rose with her own beside it and the badge; a Swim brand's pieces each on a line. At
/// the accessibility sizes each part stacks under the name.
struct MySizesListRowView: View {
    let row: MySizesListRow
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        if row.lines.count > 1 {
            VStack(alignment: .leading, spacing: 6) {
                nameLine
                ForEach(Array(row.lines.enumerated()), id: \.offset) { _, line in
                    // Phase 464's rule: on one line where the piece, the size and the badge fit; each on its own where not.
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .center, spacing: 8) {
                            piece(line)
                            Spacer(minLength: 4)
                            size(line, large: 22)
                            pill(line)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            piece(line)
                            size(line, large: 22)
                            pill(line)
                        }
                    }
                }
            }
            .padding(.vertical, 4)
        } else if let line = row.lines.first {
            if typeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 6) {
                    nameLine
                    if let piece = line.piece { WholeWords(piece).font(.subheadline).foregroundStyle(Theme.soft) }
                    size(line, large: 26)
                    pill(line)
                    sub
                }
                .padding(.vertical, 4)
            } else {
                HStack(alignment: .center, spacing: 10) {
                    MySizesBrandTile(id: row.id, name: row.name)
                    VStack(alignment: .leading, spacing: 2) {
                        WholeWords(row.name)
                            .font(.headline)
                            .foregroundStyle(Theme.ink)
                        if let piece = line.piece { WholeWords(piece).font(.footnote).foregroundStyle(Theme.soft) }
                        sub
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    VStack(alignment: .trailing, spacing: 4) {
                        size(line, large: 26)
                        pill(line)
                    }
                    .fixedSize()
                }
                .padding(.vertical, 4)
            }
        }
    }

    private var nameLine: some View {
        HStack(spacing: 10) {
            MySizesBrandTile(id: row.id, name: row.name)
            WholeWords(row.name)
                .font(.headline)
                .foregroundStyle(Theme.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder private func piece(_ line: MySizesListLine) -> some View {
        if let piece = line.piece {
            WholeWords(piece)
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
        }
    }

    @ViewBuilder private var sub: some View {
        if let sub = row.sub {
            WholeWords(sub)
                .font(.footnote)
                .foregroundStyle(Theme.soft)
        }
    }

    @ViewBuilder private func size(_ line: MySizesListLine, large: CGFloat) -> some View {
        if let size = line.size {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(size)
                    .font(Theme.heading(large))
                    .foregroundStyle(Theme.rose)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if let own = line.own {
                    Text("your \(own)")
                        .font(.subheadline)
                        .foregroundStyle(Theme.soft)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
            }
        } else if let headline = line.headline {
            WholeWords(headline)
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
        }
    }

    @ViewBuilder private func pill(_ line: MySizesListLine) -> some View {
        if let badge = line.badge { MySizesBadge(text: badge, tone: line.tone) }
    }
}

// MARK: Phase 523, Stage 2 (UX-7, D; Dan's pick of 2026-11-27): My sizes grouped by the size each brand gives her

/// The words the grouped views say themselves; the rest come with the engine's groups (answers.js MY_GROUP_WORDS).
enum MySizesGroupWords {
    /// Dan's "+[n] more" (2026-11-27): the chip that opens the rest of a card's brands.
    static func more(_ n: Int) -> String { "+\(n) more" }
    /// The chips a badge shows before "+[n] more": nine at the default text sizes, four at the accessibility sizes.
    static let chips = 9
    static let chipsLarge = 4
    /// A brand's letter tile: its monogram's colors, picked from its name, the same on every screen.
    static func tileIndex(_ name: String) -> Int {
        var n: UInt32 = 7
        for unit in name.utf16 { n = n &* 31 &+ UInt32(unit) }
        return Int(n % UInt32(Theme.monogram.count))
    }
}

/// Phase 523 (Shop option 1, Dan's pick of 2026-11-27): a brand's letter tile in My sizes. A brand with its own store on
/// Shop's list takes that store's tile, tinted by its type, as Shop draws it; any other the app's monogram.
struct MySizesBrandTile: View {
    let id: String
    let name: String

    var body: some View {
        if let store = ShopStoreList.shared.store(brand: id) {
            ShopTypeTile(store: store, name: name)
        } else {
            StoreMonogram(name: name, index: MySizesGroupWords.tileIndex(name))
        }
    }
}

/// Chips that wrap onto as many lines as they need; a chip wider than the line wraps its own words.
struct ChipFlow: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        // Asked for its ideal size (no width, or an infinite one), the chips on one line, as wide as they are.
        let width = proposal.width.flatMap { $0.isFinite ? $0 : nil }
        let placed = arrange(width: width ?? .infinity, subviews: subviews)
        return CGSize(width: width ?? placed.widest, height: placed.height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let placed = arrange(width: bounds.width, subviews: subviews)
        for (index, frame) in placed.frames.enumerated() {
            subviews[index].place(at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                                  proposal: ProposedViewSize(width: frame.width, height: frame.height))
        }
    }

    private func arrange(width: CGFloat, subviews: Subviews) -> (frames: [CGRect], height: CGFloat, widest: CGFloat) {
        var frames: [CGRect] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var line: CGFloat = 0
        var widest: CGFloat = 0
        for subview in subviews {
            var size = subview.sizeThatFits(.unspecified)
            if size.width > width {
                size = subview.sizeThatFits(ProposedViewSize(width: width, height: nil))
                size.width = min(size.width, width)
            }
            if x > 0 && x + size.width > width {
                x = 0
                y += line + spacing
                line = 0
            }
            frames.append(CGRect(x: x, y: y, width: size.width, height: size.height))
            widest = max(widest, x + size.width)
            x += size.width + spacing
            line = max(line, size.height)
        }
        return (frames, y + line, widest)
    }
}

/// A tab grouped by size, as sections of My sizes' own list: each section's cards (one per size, its brands as chips
/// under their badges), "Other sizes" (a size one or two brands give, each brand's own row), and every refusal in one
/// line at the bottom, "Brands without your size ([n])", that opens to each brand with its badge and reason.
struct MySizesGroupedSections: View {
    let groups: MySizesGroups
    /// "bras", "swim" or "underwear": the tab, in the identifiers and the open cards' keys.
    let tab: String
    /// Opens a brand's page, by its id (Bras); nil where a brand has no page of its own (Swim and Underwear).
    var open: ((String) -> Void)?
    @Binding var expanded: Set<String>
    /// The tabs whose refusals line is open.
    @Binding var refusalsOpen: Set<String>
    @Environment(\.dynamicTypeSize) private var typeSize

    /// This tab's refusals line, open or closed.
    private var lineOpen: Binding<Bool> {
        Binding(get: { refusalsOpen.contains(tab) }, set: { open in
            if open { refusalsOpen.insert(tab) } else { refusalsOpen.remove(tab) }
        })
    }

    var body: some View {
        ForEach(groups.sections) { section in
            ForEach(Array(section.cards.enumerated()), id: \.element.key) { index, card in
                // Each size its own card: the first under the section's heading.
                if index == 0 {
                    Section {
                        cardView(section, card)
                    } header: {
                        WholeWords(section.heading)
                            .accessibilityIdentifier("mySizesSection-\(tab)-\(section.key)")
                    }
                } else {
                    Section { cardView(section, card) }
                }
            }
            if !section.others.isEmpty {
                Section {
                    ForEach(Array(section.others.enumerated()), id: \.offset) { _, row in
                        rowButton(row, id: "mySizesOther-\(tab)-\(section.key)-\(row.id)", refused: false)
                    }
                } header: {
                    // With no card above it, the section's own heading first.
                    VStack(alignment: .leading, spacing: 4) {
                        if section.cards.isEmpty {
                            WholeWords(section.heading)
                                .accessibilityIdentifier("mySizesSection-\(tab)-\(section.key)")
                        }
                        WholeWords(groups.othersTitle)
                            .accessibilityIdentifier("mySizesOthers-\(tab)-\(section.key)")
                    }
                }
            }
        }
        if let title = groups.refusedTitle, !groups.refused.isEmpty {
            Section {
                DisclosureGroup(isExpanded: lineOpen) {
                    ForEach(Array(groups.refused.enumerated()), id: \.offset) { index, row in
                        rowButton(row, id: "mySizesRefusedRow-\(tab)-\(row.id)-\(index)", refused: true)
                    }
                } label: {
                    // On the title only (Phase 461: on the group, SwiftUI passed it to every row inside).
                    WholeWords(title)
                        .font(.headline)
                        .foregroundStyle(Theme.ink)
                        .accessibilityIdentifier("mySizesRefused-\(tab)")
                }
                .tint(Theme.rose)
            }
        }
    }

    private func cardKey(_ section: MySizesGroupSection, _ card: MySizesGroupCard) -> String {
        "\(tab)|\(section.key)|\(card.key)"
    }

    private func cardView(_ section: MySizesGroupSection, _ card: MySizesGroupCard) -> some View {
        let key = cardKey(section, card)
        let opened = expanded.contains(key)
        let limit = typeSize.isAccessibilitySize ? MySizesGroupWords.chipsLarge : MySizesGroupWords.chips
        return VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                if card.size != nil {
                    Text(card.shown)
                        .font(Theme.heading(30))
                        .foregroundStyle(Theme.rose)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                } else {
                    WholeWords(card.shown)
                        .font(.headline)
                        .foregroundStyle(Theme.soft)
                }
                WholeWords(card.brandsLine)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(card.shown), \(card.brandsLine)")
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("mySizesGroup-\(tab)-\(section.key)-\(card.key)")
            ForEach(Array(card.badges.enumerated()), id: \.offset) { index, group in
                VStack(alignment: .leading, spacing: 6) {
                    if let badge = group.badge {
                        MySizesBadge(text: badge, tone: group.tone)
                            .accessibilityIdentifier("mySizesGroupBadge-\(tab)-\(section.key)-\(card.key)-\(index)")
                    }
                    let shown = opened ? group.ids : Array(group.ids.prefix(limit))
                    ChipFlow(spacing: 6) {
                        ForEach(shown, id: \.self) { id in
                            chip(id, section: section, card: card, badge: group.badge)
                        }
                        if !opened && group.ids.count > limit {
                            Button {
                                expanded.insert(key)
                            } label: {
                                Text(MySizesGroupWords.more(group.ids.dropFirst(limit).count))
                                    .font(.footnote.weight(.semibold))
                                    .foregroundStyle(Theme.plum)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(Capsule().fill(Theme.blush))
                                    .overlay(Capsule().stroke(Theme.blushLine))
                                    .contentShape(Capsule())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(MySizesGroupWords.more(group.ids.dropFirst(limit).count))
                            .accessibilityHint("Shows every brand with this size.")
                            .accessibilityIdentifier("mySizesMore-\(tab)-\(section.key)-\(card.key)-\(index)")
                        }
                    }
                }
            }
        }
        .padding(.vertical, 6)
    }

    @ViewBuilder private func chip(_ id: String, section: MySizesGroupSection, card: MySizesGroupCard, badge: String?) -> some View {
        let name = groups.names[id] ?? id
        let spoken = [name, card.size, badge].compactMap { $0 }.joined(separator: ", ")
        let label = WholeWords(name)
            .font(.footnote)
            .foregroundStyle(Theme.inkB)
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .background(Capsule().fill(Theme.grayB))
            .overlay(Capsule().stroke(Theme.lineB))
            .contentShape(Capsule())
        if let open {
            Button { open(id) } label: { label }
                .buttonStyle(.plain)
                .accessibilityLabel(spoken)
                .accessibilityHint("Shows why, and your sister sizes.")
                .accessibilityIdentifier("mySizesChip-\(tab)-\(section.key)-\(id)")
        } else {
            label
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spoken)
                .accessibilityIdentifier("mySizesChip-\(tab)-\(section.key)-\(id)")
        }
    }

    @ViewBuilder private func rowButton(_ row: MySizesGroupRow, id: String, refused: Bool) -> some View {
        let spoken = MySizesGroupRowView.spoken(row, refused: refused)
        if let open {
            Button { open(row.id) } label: {
                HStack(spacing: 8) {
                    MySizesGroupRowView(row: row, refused: refused)
                    Image(systemName: "chevron.forward")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(spoken)
            .accessibilityHint("Shows why, and your sister sizes.")
            .accessibilityAddTraits(.isButton)
            .accessibilityIdentifier(id)
        } else {
            MySizesGroupRowView(row: row, refused: refused)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spoken)
                .accessibilityIdentifier(id)
        }
    }
}

/// One brand's own row in the grouped list: its letter tile and name, then its piece, its size large in the rose and the
/// badge (Other sizes); or, refused, its piece, the badge and its reason.
struct MySizesGroupRowView: View {
    let row: MySizesGroupRow
    var refused = false
    @Environment(\.dynamicTypeSize) private var typeSize

    /// What VoiceOver reads, in the order it is shown.
    static func spoken(_ row: MySizesGroupRow, refused: Bool) -> String {
        let size = refused ? nil : (row.size ?? row.headline)
        let own = refused ? nil : row.own.map { "your \($0)" }
        return [row.name, row.piece, size, own, row.badge, refused ? row.reason : nil]
            .compactMap { $0 }
            .map { $0.trimmingCharacters(in: CharacterSet(charactersIn: ". ")) }
            .joined(separator: ", ") + "."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 10) {
                MySizesBrandTile(id: row.id, name: row.name)
                WholeWords(row.name)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            if refused {
                if let piece = row.piece {
                    WholeWords(piece)
                        .font(.footnote)
                        .foregroundStyle(Theme.soft)
                }
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        pill
                        reason
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        pill
                        reason
                    }
                }
            } else {
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .center, spacing: 8) {
                        piece
                        Spacer(minLength: 4)
                        sizeAndOwn
                        pill
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        piece
                        sizeAndOwn
                        pill
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }

    @ViewBuilder private var piece: some View {
        if let piece = row.piece {
            WholeWords(piece)
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
        }
    }

    private var sizeAndOwn: some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            if let size = row.size {
                Text(size)
                    .font(Theme.heading(26))
                    .foregroundStyle(Theme.rose)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            } else if let headline = row.headline {
                WholeWords(headline)
                    .font(.headline)
                    .foregroundStyle(Theme.soft)
            }
            if let own = row.own {
                Text("your \(own)")
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
    }

    @ViewBuilder private var pill: some View {
        if let badge = row.badge { MySizesBadge(text: badge, tone: row.tone) }
    }

    @ViewBuilder private var reason: some View {
        if let reason = row.reason {
            WholeWords(reason)
                .font(.footnote)
                .foregroundStyle(Theme.soft)
        }
    }
}

/// A size, her own beside it where the label differs, its badge, and the reason.
///
/// Phase 464 (Dan's brief, item 2: the "Strong Match" pill wrapped onto two lines on a brand
/// page, and on a large phone the pills sat a little off): the pill is never wrapped and sits
/// centred on the size it labels; where the row's parts don't fit on one line they stack,
/// the label above, the size, then the pill, rather than squeezing the pill.
struct MySizesCellView: View {
    let cell: MySizesCell
    var prominent = true

    private var sizeFont: Font {
        if cell.size == nil { return .body.weight(.semibold) }
        return prominent ? .title2.weight(.semibold) : .title3.weight(.semibold)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ViewThatFits(in: .horizontal) {
                // All on one line: the label, the size, her own, the pill.
                HStack(alignment: .center, spacing: 8) {
                    title
                    sizeWithOwn
                    pill
                }
                // The label above; the size, her own and the pill on the next line.
                VStack(alignment: .leading, spacing: 4) {
                    title
                    HStack(alignment: .center, spacing: 8) {
                        sizeWithOwn
                        pill
                    }
                }
                // Each part on its own line.
                VStack(alignment: .leading, spacing: 4) {
                    title
                    size
                    own
                    pill
                }
            }
            // Phase 430 (Dan's decision 5): a row's short reason, else its "Why".
            if !(cell.reason ?? cell.why).isEmpty {
                WholeWords(cell.reason ?? cell.why)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
            }
        }
    }

    @ViewBuilder private var title: some View {
        if let title = cell.title {
            WholeWords(title)
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
        }
    }

    @ViewBuilder private var size: some View {
        if cell.size == nil {
            WholeWords(cell.shown)
                .font(sizeFont)
                .foregroundStyle(Theme.soft)
        } else {
            Text(cell.shown)
                .font(sizeFont)
                .foregroundStyle(Theme.ink)
                // Phase 429: a size never breaks inside itself ("S-FC", "XXL/1X").
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }

    @ViewBuilder private var own: some View {
        if let own = cell.own {
            Text("your \(own)")
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }

    private var sizeWithOwn: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            size
            own
        }
    }

    @ViewBuilder private var pill: some View {
        if cell.size != nil, let badge = cell.badge {
            MySizesBadge(text: badge, tone: cell.tone)
        }
    }
}

/// The card's badge looks (popup.css .styleFitBadge, src/badgeCopy.js ratingLookClass()),
/// the same values in light and dark. Phase 430 (the rating rework, Dan's pick of 2026-10-13,
/// option C): Best Match solid deep green with white text, larger, no check and no bold;
/// Strong Match soft teal; Good Match (her own size or her sister size) soft sky blue; Fair
/// Match soft lilac. Phase 418 had one green family that faded as the rating got less sure.
/// The badges that are not a rating ("neutral") a calm rose outline; the warning look ("warn")
/// only for a real problem.
enum MySizesTone {
    /// The tones drawn as an outline, not a filled pill.
    static func isCalm(_ tone: String) -> Bool {
        !["great", "good", "sister", "likely", "uncertain", "warn"].contains(tone)
    }

    // Phase 430 (Dan's pick, 2026-10-13, option C): the popup's colours
    // (popup.css): Best solid deep green with white text, Strong soft teal,
    // Good soft sky blue, Fair soft lilac.
    static func text(_ tone: String) -> Color {
        switch tone {
        case "great": return Color(light: 0xFFFFFF, dark: 0xFFFFFF)
        case "good": return Color(light: 0x0B4F47, dark: 0xB4EAE1)
        case "sister", "likely": return Color(light: 0x1F3F6C, dark: 0xCADCF6)
        case "uncertain": return Color(light: 0x4A3870, dark: 0xDFD2F4)
        case "warn": return Color(light: 0x804A43, dark: 0xF6C6BE)
        default: return Color(light: 0x57493F, dark: 0xD9CCC5)
        }
    }

    static func pill(_ tone: String) -> Color {
        switch tone {
        case "great": return Color(light: 0x237652, dark: 0x2E8159)
        case "good": return Color(light: 0xC4EAE3, dark: 0x15423D)
        case "sister", "likely": return Color(light: 0xDCE6F8, dark: 0x1F3552)
        case "uncertain": return Color(light: 0xEDE4F7, dark: 0x352B4C)
        case "warn": return Color(light: 0xFFEBE8, dark: 0x4A2925)
        default: return Color.clear
        }
    }


    /// The calm tones' rose outline (popup.css --calm-line).
    static let outline = Color(light: 0xB5788A, dark: 0xB07A88)
}

struct MySizesBadge: View {
    let text: String
    let tone: String
    /// On the Shop tab's rose band, where a calm badge is cream on the rose.
    var onBand = false

    var body: some View {
        let calm = MySizesTone.isCalm(tone)
        let best = tone == "great"
        // Phase 430 (Dan's decision 2): no check mark and no bold on Best Match;
        // it stays the larger, darkest badge. On the Shop bar's rose band its
        // solid pill, about as dark as the rose, gets a thin cream edge.
        // Phase 464 (Dan's brief, item 2): a pill is never wrapped; where it can't fit beside
        // what it labels, the row stacks (MySizesCellView, ShopSizeBar). Its padding even on
        // every side of the words, a little taller than before.
        Text(text)
            .font(best ? .subheadline.weight(.semibold) : .footnote.weight(.semibold))
            .lineLimit(1)
            .fixedSize()
            .foregroundStyle(calm && onBand ? Theme.cream : MySizesTone.text(tone))
            .padding(.horizontal, best ? 12 : 10)
            .padding(.vertical, 4)
            .background(Capsule().fill(MySizesTone.pill(tone)))
            .overlay(Capsule().strokeBorder(calm ? (onBand ? Theme.cream.opacity(0.85) : MySizesTone.outline)
                : (best && onBand ? Theme.cream.opacity(0.85) : Color.clear), lineWidth: 1))
    }
}

/// One brand, tapped: each size with its full reason, the fit check tip, her
/// sister sizes in the brand's labels, and its letter sizes style by style.
struct MySizesBrandView: View {
    let row: MySizesRow
    @ObservedObject var model: MySizesModel
    @State private var detail: MySizesBrand?
    @State private var failed = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let detail, detail.ok {
                    content(detail)
                } else if failed {
                    WholeWords("This brand couldn't be worked out. Go back and try again.")
                        .foregroundStyle(Theme.ink)
                } else {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                }
            }
            .padding(16)
            .frame(maxWidth: 720, alignment: .leading)
            .frame(maxWidth: .infinity)
            // Phase 465 (the 1.0.6 release build's run 101): the page as one container, so the UI tests read what
            // this page says apart from the My sizes list under it (its row for the brand names the same letter).
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("mySizesBrandPage")
        }
        .background(Theme.page)
        .navigationTitle(row.name)
        .navigationBarTitleDisplayMode(.inline)
        .task(id: model.saved) {
            guard let saved = model.saved else { return }
            let answer = await MySizesEngine.shared.brand(saved: saved, id: row.id)
            detail = answer
            failed = answer?.ok != true
            // Phase 476: a brand's own page with her size; the prompt counts it and, at a good moment, asks.
            if let answer, answer.ok { RatingPrompt.shared.shown(brand: row.id, sections: answer.sections ?? []) }
        }
        .onDisappear { RatingPrompt.shared.left(brand: row.id) }
    }

    @ViewBuilder private func content(_ detail: MySizesBrand) -> some View {
        WholeWords(detail.name ?? row.name)
            .font(Theme.heading(28))
            .foregroundStyle(Theme.ink)
            .accessibilityAddTraits(.isHeader)
        if let your = detail.your {
            WholeWords("Your size: \(your)")
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
        }
        ForEach(detail.sections ?? [], id: \.self) { section in
            if section.kind == "bandCup", let cell = section.cell {
                bandCup(section, cell)
            } else if section.kind == "letters" {
                letters(section)
            }
        }
        // Phase 459 (Dan's brief, item 2): the fit check tip once, at the end. The line
        // about brands in general is said once, on My sizes' top card, not here.
        if let tip = detail.tip {
            WholeWords(tip)
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
                .accessibilityIdentifier("mySizesTip")
        }
    }

    private func heading(_ text: String) -> some View {
        WholeWords(text)
            .font(.headline)
            .foregroundStyle(Theme.ink)
            .accessibilityAddTraits(.isHeader)
    }

    private func panel<Inside: View>(@ViewBuilder _ inside: () -> Inside) -> some View {
        VStack(alignment: .leading, spacing: 10) { inside() }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.panel))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line))
    }

    private func sizeLine(_ cell: MySizesCell) -> some View {
        MySizesCellView(cell: MySizesCell(title: cell.title, size: cell.size, own: cell.own, connection: cell.connection, badge: cell.badge,
                                          tone: cell.tone, rating: cell.rating, refused: cell.refused, varies: cell.varies,
                                          headline: cell.headline, why: "", tip: nil))
            .accessibilityElement(children: .combine)
    }

    private func bandCup(_ section: MySizesSection, _ cell: MySizesCell) -> some View {
        panel {
            sizeLine(cell)
            heading(section.title)
                .accessibilityIdentifier("mySizesWhyTitle")
            WholeWords(cell.why)
                .foregroundStyle(Theme.ink)
                .accessibilityIdentifier("mySizesWhy")
            // Phase 470: under the "Why".
            NavigationLink {
                FitGuideView()
            } label: {
                WholeWords(FitGuideWords.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.rose)
                    .frame(minHeight: 44, alignment: .leading)
            }
            .accessibilityLabel(FitGuideWords.title)
            .accessibilityIdentifier("mySizesBrandFitGuide")
            if let sisters = section.sisters, !sisters.isEmpty {
                heading("Sister sizes")
                ForEach(sisters, id: \.self) { sister in
                    sisterLine(sister)
                }
            }
        }
    }

    /// Phase 459 (Dan's brief, item 5): a sister size the brand doesn't make is dimmed,
    /// smaller, with its short "Not made" note, so it never reads as a size she could buy;
    /// it stays listed, so she sees why her snugger or roomier band isn't offered.
    private func sisterLine(_ sister: MySizesSister) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            // Phase 464 (Dan's brief, item 2): on one line where they fit, else each on its own.
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 8) { sisterParts(sister) }
                VStack(alignment: .leading, spacing: 2) { sisterParts(sister) }
            }
            WholeWords(sister.note ?? sister.reason)
                .font(sister.carried ? .subheadline : .footnote)
                .foregroundStyle(sister.carried ? Theme.soft : Theme.muted)
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("mySizesSister-\(sister.size)")
    }

    @ViewBuilder private func sisterParts(_ sister: MySizesSister) -> some View {
        Text(sister.size)
            .font(sister.carried ? .title3.weight(.semibold) : .subheadline.weight(.semibold))
            .foregroundStyle(sister.carried ? Theme.ink : Theme.muted)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        if let own = sister.own {
            Text("your \(own)")
                .font(.subheadline)
                .foregroundStyle(sister.carried ? Theme.soft : Theme.muted)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        WholeWords(sister.place)
            .font(.subheadline)
            .foregroundStyle(sister.carried ? Theme.soft : Theme.muted)
    }

    /// Phase 459 (Dan's brief, items 1 and 2): "Letter sizes" once, as the panel's heading.
    /// Her letter said once where every letter style gives the same, or "Read on each
    /// listing" once; where the styles differ, each on its own line. Never her band and cup
    /// size for a style sold in S/M/L.
    private func letters(_ section: MySizesSection) -> some View {
        panel {
            heading(section.title)
            if let summary = section.summary {
                sizeLine(summary)
                    .accessibilityIdentifier("mySizesLetters")
                if !summary.why.isEmpty {
                    WholeWords(summary.why)
                        .font(.subheadline)
                        .foregroundStyle(summary.varies == true ? Theme.soft : Theme.ink)
                        .accessibilityIdentifier("mySizesLettersWhy")
                }
            }
            ForEach(Array((section.styles ?? []).enumerated()), id: \.offset) { index, style in
                VStack(alignment: .leading, spacing: 6) {
                    if index > 0 || section.summary != nil { Divider() }
                    sizeLine(style)
                    if !style.why.isEmpty {
                        WholeWords(style.why)
                            .font(.subheadline)
                            .foregroundStyle(style.varies == true ? Theme.soft : Theme.ink)
                    }
                }
            }
        }
    }
}

/// "Update measurements": the extension's form, in the app. The extension's
/// words, its checks and its saved shape (MySizesEngine.entry()).
///
/// Phase 412: the one short screen that asks for her measurements, wherever
/// they are first needed: in a sheet from the Shop tab's size bar, or in My
/// sizes itself (`inline`) when nothing is saved. Two boxes, "How do I
/// measure?" with the card's own drawings and sentences, and Save.
///
/// Phase 415 (Dan's decisions 1, 8 and 9, 2026-10-10): the same screen is the
/// welcome's (`welcome`), and "Update measurements" everywhere; each box sits
/// beside the new drawing of where its tape goes, "How do I measure?" opens the
/// guide, and the first time she is here a hint points to it ("Need help?
/// Follow our guide"). The calculator is folded in here: her size, sister sizes
/// and her size at each brand are in Home and My sizes.
struct MySizesFormView: View {
    enum Mode { case sheet, inline, welcome }

    @ObservedObject var model: MySizesModel
    var mode: Mode = .sheet
    /// The welcome's own end, after a save or "Not now" (instead of closing a sheet).
    var finished: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @ObservedObject private var places = ShopPlaces.shared
    @FocusState private var focused: MySizesField?
    @State private var unit = "in"
    @State private var underbust = ""
    @State private var bust = ""
    @State private var message: String?
    @State private var saving = false
    @State private var deleteArmed = false
    @State private var showGuide = false
    /// Phase 508 (SU-2): what the optional boxes hold (waist and hips), by key, with the swimUnderwear flag on.
    @State private var optionalValues: [String: String] = [:]
    /// Phase 508: where the form scrolls to once it opens (Home's row opens it at the optional group).
    @State private var scrollTarget: MySizesFormMark?
    /// Phase 508: opened from Home's row, "Add waist and hips": at the optional group.
    var startAtOptional = false

    init(model: MySizesModel, inline: Bool = false) {
        self.model = model
        self.mode = inline ? .inline : .sheet
    }

    /// Phase 508 (SU-2): Update measurements, opened at its optional group (Home's "Add waist and hips").
    init(model: MySizesModel, startAtOptional: Bool) {
        self.model = model
        self.mode = .sheet
        self.startAtOptional = startAtOptional
    }

    /// Phase 508 (SU-2, RULEBOOK 497.11): the optional group, with the swimUnderwear flag on, in Update measurements only
    /// (the welcome and My sizes' first entry keep their two numbers: round 3, "Waist and hips stay out of the welcome").
    private var optionalGroupShown: MySizesOptional? {
        guard AppFlags.swimUnderwear, mode == .sheet else { return nil }
        return model.optionalFields
    }

    /// The line under the form about what the app keeps. Phase 419: the same measurements as Measured Size in Safari,
    /// and deleting here deletes there too (the card says the same in Safari, src/browserCompat.js).
    static func keptLine(_ device: String) -> String {
        // Phase 520 (RULEBOOK words P3): what Delete does, not a privacy claim (Dan's rule of 2026-11-17).
        "Measured Size in Safari uses the same measurements, and deleting your saved data here deletes it there too."
    }

    init(model: MySizesModel, mode: Mode, finished: (() -> Void)? = nil) {
        self.model = model
        self.mode = mode
        self.finished = finished
    }

    // popup.js's examples, inches and their centimetres.
    private var underbustExample: String { unit == "cm" ? "e.g. 87.0" : "e.g. 34.25" }
    private var bustExample: String { unit == "cm" ? "e.g. 97.8" : "e.g. 38.50" }
    private var unitName: String { unit == "cm" ? "cm" : "in" }

    var body: some View {
        switch mode {
        case .inline, .welcome:
            form
        case .sheet:
            NavigationStack {
                form
                    // Phase 520 (the 1.1.0 audit, known item 2): at the accessibility sizes the bar's title read
                    // "Update measurem…"; there the title is the form's own heading, whole.
                    .navigationTitle(typeSize.isAccessibilitySize ? "" : "Update measurements")
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
    }

    private var form: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                switch mode {
                case .welcome:
                    welcomeHeader
                case .inline:
                    VStack(alignment: .leading, spacing: 8) {
                        WholeWords("Your size at every brand")
                            .font(Theme.heading(26))
                            .foregroundStyle(Theme.ink)
                            .accessibilityAddTraits(.isHeader)
                        // Phase 520 (RULEBOOK words E24d and P4): what she does, with no privacy line.
                        WholeWords("Save your measurements once to see your size at each brand, in that brand's own labels.")
                            .foregroundStyle(Theme.soft)
                    }
                    .accessibilityElement(children: .contain)
                    .accessibilityIdentifier("mySizesEmpty")
                case .sheet:
                    if typeSize.isAccessibilitySize {
                        WholeWords("Update measurements")
                            .font(.title2.weight(.bold))
                            .foregroundStyle(Theme.ink)
                            .accessibilityAddTraits(.isHeader)
                            .accessibilityIdentifier("updateMeasurementsHeading")
                    }
                    WholeWords("Two numbers from a soft tape measure. Your size updates everywhere in the app.")
                        .foregroundStyle(Theme.soft)
                }
                Picker("Unit", selection: $unit) {
                    Text("Inches").tag("in")
                    Text("cm").tag("cm")
                }
                .pickerStyle(.segmented)
                .accessibilityIdentifier("mySizesUnit")
                entry(.underbust, title: "Underbust", detail: "Measure snugly, directly under your bust.", text: $underbust, prompt: underbustExample, id: "mySizesUnderbust")
                entry(.bust, title: "Bust", detail: "Measure around the fullest part of your bust.", text: $bust, prompt: bustExample, id: "mySizesBust")
                // Phase 508 (SU-2): waist and hips in their own group, with the swimUnderwear flag on only.
                if let group = optionalGroupShown {
                    optionalGroup(group)
                }
                howToMeasure
                if let message {
                    WholeWords(message)
                        .foregroundStyle(Theme.rose)
                        .accessibilityIdentifier("mySizesError")
                }
                Button {
                    save()
                } label: {
                    WholeWords(mode == .welcome ? "See my size" : "Save measurements", alignment: .center)
                        .font(.headline)
                        .foregroundStyle(Theme.cream)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.iconRose))
                }
                .buttonStyle(.plain)
                .disabled(saving)
                .accessibilityLabel(mode == .welcome ? "See my size" : "Save measurements")
                .accessibilityIdentifier("mySizesSave")
                if mode == .welcome {
                    Button("Not now") {
                        places.finishedWelcome()
                        finished?()
                    }
                    .font(.subheadline.weight(.semibold))
                    .tint(Theme.rose)
                    .frame(maxWidth: .infinity)
                    .accessibilityHint("Skips this. You can add your measurements later in Home.")
                    .accessibilityIdentifier("welcomeNotNow")
                }
                WholeWords(MySizesFormView.keptLine(Device.name))
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
                    .accessibilityIdentifier("mySizesKeptLine")
                    .id(MySizesFormMark.footer)
                if model.saved != nil && mode != .welcome {
                    Button(role: .destructive) {
                        delete()
                    } label: {
                        WholeWords(deleteArmed ? "Press again to delete everything Measured Size saved" : "Delete my saved data", alignment: .center)
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .accessibilityLabel(deleteArmed ? "Press again to delete everything Measured Size saved" : "Delete my saved data")
                    .accessibilityIdentifier("mySizesDelete")
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        // Phase 415: whichever box has the keyboard, both sit above it, so the other
        // can always be tapped (run 38117668736: with the underbust box focused, the
        // bust box sat under the keyboard's bar and a tap on it never reached it).
        // At once, with no delay (Dan, at the merge): a delayed scroll moved "See my size"
        // under a tap that came just after typing (run 38119848811's welcome test).
        // Run 38121979076: centring the bust box put the big "See my size" (or "Save
        // measurements") under the keyboard's bar. With the bust box focused, the form
        // scrolls to its footer, below the button, so the button sits well above the
        // keyboard and its bar; with the underbust box focused, the bust box stays in reach.
        .onChange(of: focused) { _, now in
            switch now {
            case .underbust?: proxy.scrollTo(MySizesField.bust, anchor: .center)
            case .bust?:
                // Phase 520 (the pre-run review): with the waist and hips boxes under it, bust is not the last box, so the
                // next one comes to the middle, as underbust's does; scrolling to the footer pushed the bust box off the top.
                if case .extra(let next)? = nextOptionalField {
                    proxy.scrollTo(MySizesField.extra(next), anchor: .center)
                } else {
                    proxy.scrollTo(MySizesFormMark.footer, anchor: .bottom)
                }
            // Phase 508: an optional box, as underbust: the next box in the middle of what the keyboard leaves, so it can
            // be tapped; the last, as bust: the footer at the bottom, the button above the keyboard.
            case .extra?:
                if case .extra(let next)? = nextOptionalField {
                    proxy.scrollTo(MySizesField.extra(next), anchor: .center)
                } else {
                    proxy.scrollTo(MySizesFormMark.footer, anchor: .bottom)
                }
            case nil: break
            }
        }
        // Phase 508: opened from Home's row, at the optional group.
        .onChange(of: scrollTarget) { _, target in
            guard let target else { return }
            withAnimation { proxy.scrollTo(target, anchor: .top) }
        }
        }
        .scrollDismissesKeyboard(.interactively)
        .background(mode == .welcome ? AnyView(Theme.welcomeWash.ignoresSafeArea()) : AnyView(Theme.page.ignoresSafeArea()))
        .sheet(isPresented: $showGuide) { MeasureGuideView() }
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                if mode == .sheet {
                    Button("Cancel") { dismiss() }
                }
            }
            // Always in reach: the decimal keyboard has no return key and can cover the form's button.
            ToolbarItem(placement: .confirmationAction) {
                if mode != .welcome {
                    Button("Save") { save() }
                        .disabled(saving)
                        .accessibilityIdentifier("mySizesSaveBar")
                }
            }
            // Phase 412: from one box to the next, and the keyboard away, without reaching up.
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                if focused == .underbust {
                    Button("Next") { focused = .bust }
                } else if let next = nextOptionalField {
                    // Phase 508: with the optional group, from bust to waist to hips.
                    Button("Next") { focused = next }
                } else if mode == .welcome {
                    // Phase 415: on the welcome, the last box goes straight to her size.
                    Button("See my size") { save() }
                        .fontWeight(.semibold)
                } else {
                    Button("Done") { focused = nil }
                }
            }
        }
        .task {
            guard let saved = model.saved, let fields = await MySizesEngine.shared.fields(saved: saved) else {
                // Phase 412: asked for from the Shop tab, the first box is ready to type in.
                if mode == .sheet {
                    try? await Task.sleep(nanoseconds: 600_000_000)
                    focused = .underbust
                }
                return
            }
            unit = fields.unit
            underbust = fields.underbust
            bust = fields.bust
            // Phase 508: and the optional measurements saved with them, as she typed them.
            optionalValues = fields.optionalBoxes ?? [:]
        }
        .task {
            // Phase 520 (Dan's answer 2, 2026-11-24): the form reads the flag itself, whatever screen opened first. Its
            // waist and hips group came from My sizes' list, which only Home or My sizes starts, so opened straight at the
            // Shop the form had its two numbers alone (full run 2, 45529937477).
            guard AppFlags.swimUnderwear, mode == .sheet, model.optionalFields == nil else { return }
            model.refreshOptional()
        }
        .task {
            // Phase 508: opened from Home's row, the form scrolls to its optional group once it shows.
            guard startAtOptional, AppFlags.swimUnderwear else { return }
            for _ in 0..<20 where model.optionalFields == nil {
                try? await Task.sleep(nanoseconds: 100_000_000)
            }
            try? await Task.sleep(nanoseconds: 300_000_000)
            scrollTarget = MySizesFormMark.optionalGroup
        }
    }

    /// Phase 508: the box after the one with the cursor, through the optional group; nil where "Done" (or the welcome's
    /// button) comes next, as before.
    private var nextOptionalField: MySizesField? {
        guard let group = optionalGroupShown, let focused else { return nil }
        let keys = group.fields.map { $0.key }
        switch focused {
        case .bust: return keys.first.map { MySizesField.extra($0) }
        case .extra(let key):
            guard let at = keys.firstIndex(of: key), at + 1 < keys.count else { return nil }
            return .extra(keys[at + 1])
        case .underbust: return nil
        }
    }

    /// Phase 508 (SU-2, RULEBOOK 497.11; Phase 497's approved form): "For swim and underwear (optional)", then each
    /// measurement of the declared list with its one line on where to measure and its box, in the form's own style.
    private func optionalGroup(_ group: MySizesOptional) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            WholeWords(group.heading)
                .font(.headline)
                .foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("mySizesOptionalHeading")
            ForEach(group.fields, id: \.key) { field in
                optionalEntry(field)
            }
        }
        .padding(.top, 4)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("mySizesOptional")
        .id(MySizesFormMark.optionalGroup)
    }

    /// One optional measurement: its name, its line, and the box. Phase 513 (SU-10; Dan, 2026-11-17): with the drawing
    /// of where its tape goes, as underbust's and bust's, the same size and place (beside it; above it at the largest text).
    private func optionalEntry(_ field: MySizesOptional.Field) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 14))
        return layout {
            if let tape = MeasureFigure.tape(forKey: field.key) {
                MeasureFigure(tape: tape)
                    .frame(width: 72, height: 72)
                    .padding(6)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.blush))
            }
            optionalFields(field)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("mySizesEntry-\(field.key)")
        .id(MySizesField.extra(field.key))
    }

    private func optionalFields(_ field: MySizesOptional.Field) -> some View {
        let id = "mySizes" + field.key.prefix(1).uppercased() + field.key.dropFirst()
        let text = Binding<String>(get: { optionalValues[field.key] ?? "" }, set: { optionalValues[field.key] = $0 })
        let box = MySizesField.extra(field.key)
        return VStack(alignment: .leading, spacing: 6) {
            WholeWords(field.label)
                .font(.headline)
                .foregroundStyle(Theme.ink)
                .accessibilityHidden(true)
            WholeWords(field.hint)
                .font(.footnote)
                .foregroundStyle(Theme.soft)
            HStack(spacing: 6) {
                TextField(field.label, text: text, prompt: Text(unit == "cm" ? field.exampleCm : field.exampleIn))
                    .keyboardType(.decimalPad)
                    .focused($focused, equals: box)
                    .font(.title3.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                    .accessibilityLabel(field.label)
                    .accessibilityIdentifier(id)
                Text(unitName)
                    .foregroundStyle(Theme.muted)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .contentShape(Rectangle())
            .simultaneousGesture(TapGesture().onEnded { focused = box })
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Theme.page))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(focused == box ? Theme.rose : Theme.line, lineWidth: focused == box ? 2 : 1))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Phase 415: the welcome's top: the name, the slogan and what it does.
    private var welcomeHeader: some View {
        VStack(alignment: .leading, spacing: 10) {
            BrandMark(size: 56)
                .padding(.top, 8)
            WholeWords("Measured Size")
                .font(Theme.heading(34))
                .foregroundStyle(Theme.plum)
                .accessibilityAddTraits(.isHeader)
            WholeWords(Welcome.slogan)
                .font(.title3.weight(.semibold))
                .foregroundStyle(Theme.rose)
            WholeWords(Welcome.sentence)
                .foregroundStyle(Theme.soft)
            // Phase 502 (RULEBOOK 497.6): where it works, the names from stores.json, with the Shop tab's storefront.
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "storefront")
                    .foregroundStyle(Theme.rose)
                    .accessibilityHidden(true)
                WholeWords(ShopDirectory.worksAtLine)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.ink)
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("welcomeWorksAt")
            .padding(.bottom, 4)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("welcome")
    }

    /// One measurement: the drawing of where its tape goes, its name, a line on how, and the box.
    private func entry(_ field: MySizesField, title: String, detail: String, text: Binding<String>, prompt: String, id: String) -> some View {
        // Phase 464 (Dan's brief, item 2): at the accessibility text sizes the drawing sits above the box's
        // words, so "Underbust" and its line have the width (they were squeezed beside it).
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 14))
        return layout {
            MeasureFigure(tape: field == .underbust ? .underbust : .bust)
                .frame(width: 72, height: 72)
                .padding(6)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.blush))
            VStack(alignment: .leading, spacing: 6) {
                // Phase 470 (the October 26 controls sweep; Dan, 2026-11-05): hidden from VoiceOver, so the box
                // below reads its name once, the same fix as the Band and Cup pickers.
                WholeWords(title)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                    .accessibilityHidden(true)
                WholeWords(detail)
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
                HStack(spacing: 6) {
                    TextField(title, text: text, prompt: Text(prompt))
                        .keyboardType(.decimalPad)
                        .focused($focused, equals: field)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(Theme.ink)
                        .accessibilityLabel(title)
                        .accessibilityIdentifier(id)
                    Text(unitName)
                        .foregroundStyle(Theme.muted)
                        .accessibilityHidden(true)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
                // A tap anywhere on the box puts the cursor in it (run 38114828195: a tap
                // beside the small text field left the keyboard with the other box).
                .contentShape(Rectangle())
                .simultaneousGesture(TapGesture().onEnded { focused = field })
                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Theme.page))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(focused == field ? Theme.rose : Theme.line, lineWidth: focused == field ? 2 : 1))
            }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
        .id(field)
    }

    /// "How do I measure?", and the first time, the hint pointing to it.
    private var howToMeasure: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                places.saw(hint: "measure")
                showGuide = true
            } label: {
                Label("How do I measure?", systemImage: "questionmark.circle")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.rose)
            }
            .accessibilityHint("Shows where the tape goes, with a drawing for each measurement.")
            .accessibilityIdentifier("measureHowTo")
            if places.shows(hint: "measure") {
                HintBubble(text: "Need help? Follow our guide.", detail: "A drawing shows where the tape goes for each measurement.",
                           arrow: .up, action: ("Show me", {
                               places.saw(hint: "measure")
                               showGuide = true
                           }), close: { places.saw(hint: "measure") })
                    .accessibilityIdentifier("hintMeasure")
            }
        }
    }

    private func save() {
        focused = nil
        saving = true
        // The keyboard's decimal key is a comma where she lives, in some places.
        let typed = { (text: String) in text.replacingOccurrences(of: ",", with: ".") }
        let underbustText = typed(underbust)
        let bustText = typed(bust)
        let chosenUnit = unit
        // Phase 508: with the optional group shown, what its boxes hold (a blank one is left out); else nil, as before.
        let optionalText: [String: String]? = optionalGroupShown.map { group in
            Dictionary(uniqueKeysWithValues: group.fields.map { ($0.key, typed(optionalValues[$0.key] ?? "")) })
        }
        Task {
            let problem = await model.save(underbust: underbustText, bust: bustText, unit: chosenUnit, optionalBoxes: optionalText)
            saving = false
            if let problem {
                message = problem
            } else if mode == .welcome {
                places.finishedWelcome()
                finished?()
            } else {
                dismiss()
            }
        }
    }

    private func delete() {
        if !deleteArmed {
            deleteArmed = true
            return
        }
        model.deleteAll()
        dismiss()
    }
}

enum MySizesField: Hashable {
    case underbust, bust
    /// Phase 508 (SU-2): an optional measurement's box, by its key in the declared list (waist, hips).
    case extra(String)
}

/// Phase 415: a place in the measurements form the form scrolls to. Phase 508: and the optional group.
enum MySizesFormMark: Hashable {
    case footer
    case optionalGroup
}

/// Phase 415: the welcome's words (Dan's decision 1: the name, a short warm
/// slogan, one sentence on what it does).
enum Welcome {
    static let slogan = "Find your fit, wherever you shop."
    /// Phase 520 (RULEBOOK words E24c): with the swimUnderwear flag on, Dan's trimmed line; off, the bra line as before.
    static var sentence: String {
        AppFlags.swimUnderwear ? "Measure once. Open a bra, swimsuit or underwear and see your size in that store's own labels."
            : "Measure once. On every bra you open, Measured Size shows your size in that store's own labels, and whether it's in stock."
    }
}

/// Phase 412: "How do I measure?", as the card has it since Phase 411
/// (popup.html #howToMeasureDetails): one drawing and one sentence for each
/// measurement, in the method page's words. Phase 415: its own sheet, the
/// guide, with the new drawing large.
struct MeasureGuideView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    WholeWords("You need a soft tape measure. Stand straight, breathe normally, and keep the tape level all the way around.")
                        .foregroundStyle(Theme.soft)
                    step(.underbust, "1", "**Underbust:** snug around your ribcage, just under your bust, after breathing out.")
                    step(.bust, "2", "**Bust:** around the fullest part of your bust, with the tape flat.")
                    // Phase 513 (SU-10; Dan, 2026-11-17): with the swimUnderwear flag on, waist and hips, each with its
                    // drawing and the form's own line for it (RULEBOOK 497.11), no new words.
                    if AppFlags.swimUnderwear {
                        step(.waist, "3", "**Waist:** Around your natural waist, the narrowest point.")
                        step(.hips, "4", "**Hips:** Around the fullest part of your hips.")
                    }
                }
                .padding(20)
                .frame(maxWidth: 560, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.page)
            .navigationTitle("How to measure")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .accessibilityIdentifier("measureGuideDone")
                }
            }
        }
        .accessibilityIdentifier("measureGuide")
    }

    private func step(_ tape: MeasureFigure.Tape, _ number: String, _ words: String) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            MeasureFigure(tape: tape)
                .frame(width: 180, height: 180)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.blush))
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(number)
                    .font(.headline)
                    .foregroundStyle(Theme.cream)
                    .frame(width: 28, height: 28)
                    .background(Circle().fill(Theme.iconRose))
                    .accessibilityHidden(true)
                Text(LocalizedStringKey(words))
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.line))
    }
}
