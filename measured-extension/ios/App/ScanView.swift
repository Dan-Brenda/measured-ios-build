// Phase 485: the in-store scanner (PHASE481_IN_STORE_SCANNER_FINDINGS.md and its mockup, approved by Dan on 2026-11-11
// with his changes; ANSWERS_481_SCANNER.md). She points the camera at a bra's tag and sees, at once, whether it is her
// size at that brand, her sister size or another size, and what to look for.
//
// It opens full screen from three places: Home's "Scan a tag in a store", the quick action "Scan a tag", and the Shop
// tab's "In a store? Scan a tag ›" (RootView). The camera stays open behind the result, a sheet, so "Scan another" is one
// tap. No sizing in Swift: every answer is ios/scan/answers.js's, in My sizes' own engine (MySizesEngine.scan), so the
// scanner can never name a size My sizes doesn't. Every word is the approved word.
//
// Nothing leaves the phone: the picture is read on the phone and never kept; what was read goes nowhere. "Scanned
// today" (ScannedToday.swift) keeps up to 20 tags until midnight; the heart saves one to Saved bras, with no web
// address.

import SwiftUI
import UIKit

// MARK: The engine's answers, as Swift reads them

/// A brand: one with a record (its id), or one she typed that isn't on the list (a name only).
struct ScanBrand: Hashable {
    let id: String?
    let name: String
    var object: [String: Any] { id.map { ["id": $0, "name": name] } ?? ["name": name] }
}

/// What she has answered for this tag.
struct ScanChoices {
    var brand: ScanBrand?
    var size: String?
    var style: String?
    var isBra: Bool?
    var base: String?
    /// Phase 513 (SU-11, RULEBOOK 512.9): her answer to "What are you holding?" (the swimUnderwear flag on only).
    var garment: String?

    var object: [String: Any] {
        var out: [String: Any] = [:]
        if let brand { out["brand"] = brand.object }
        if let size { out["size"] = size }
        if let style { out["style"] = style }
        if let isBra { out["isBra"] = isBra }
        if let base { out["base"] = base }
        if let garment { out["garment"] = garment }
        return out
    }
}

struct ScanOption: Hashable, Identifiable {
    let label: String
    let detail: String?
    let value: String
    var id: String { value }
}

/// One answer from ios/scan/answers.js: 'noMeasurements', 'reading', 'notABra', 'question' or 'answer'.
struct ScanResult {
    let kind: String
    let question: String?
    let eyebrow: String?
    let title: String?
    let line: String?
    let detail: String?
    let chip: String?
    let chips: [String]
    let options: [ScanOption]
    let ticket: Bool
    let relation: String?
    let brand: String?
    let tagPrinted: String?
    let big: String?
    let own: String?
    let badge: String?
    let tone: String?
    let reason: String?
    let tip: String?
    let whyTitle: String?
    let why: String?
    let accessibility: String?
    let row: String?
    /// The entry the heart saves to Saved bras (src/savedBras.js's shape).
    let saved: [String: Any]?
    /// Phase 513 (SU-11): a swim or underwear answer, the Beta's (its chip and "Report a wrong answer"); and, for
    /// "Add your hips to size this" (kind "ask"), the measurements it asks for, each box's words, and its button.
    let beta: Bool
    let fields: [MySizesOptional.Field]
    let missing: [String]
    let button: String?
    /// Phase 520 (the 1.1.0 audit, F6.3): on a reading, the size read, or nil where no size was read at all.
    let size: String?
    /// Phase 541, Dan's picks (2026-12-05). Mockup 1A: "You're holding: [size] ([Brand])", the verdict, "Look for".
    let holding: String?
    let verdict: String?
    let lookFor: String?
    /// Mockup 2: "Read as: [kind]", and whether "Change" is offered.
    let readAs: String?
    let canChange: Bool
    /// Mockup 4: "Letter sizes: M" and its badge; "Ask us to add this brand".
    let letter: String?
    let letterBadge: String?
    let addBrand: Bool
    /// The answer as the engine gave it, for the report's mail.
    let text: String

    init?(text: String?) {
        guard let text, let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], let kind = o["kind"] as? String else { return nil }
        func s(_ key: String) -> String? { o[key] as? String }
        self.kind = kind
        question = s("question"); eyebrow = s("eyebrow"); title = s("title"); line = s("line"); detail = s("detail"); chip = s("chip")
        chips = o["chips"] as? [String] ?? []
        options = (o["options"] as? [[String: Any]] ?? []).compactMap { item in
            guard let label = item["label"] as? String, let value = item["value"] as? String else { return nil }
            return ScanOption(label: label, detail: item["detail"] as? String, value: value)
        }
        ticket = (o["ticket"] as? Bool) == true
        relation = s("relation"); brand = s("brand"); tagPrinted = s("tagPrinted"); big = s("big"); own = s("own"); badge = s("badge"); tone = s("tone")
        reason = s("reason"); tip = s("tip"); whyTitle = s("whyTitle"); why = s("why"); accessibility = s("accessibility"); row = s("row")
        saved = o["saved"] as? [String: Any]
        beta = (o["beta"] as? Bool) == true
        missing = o["missing"] as? [String] ?? []
        button = s("button")
        size = s("size")
        holding = s("holding"); verdict = s("verdict"); lookFor = s("lookFor"); readAs = s("readAs")
        canChange = (o["canChange"] as? Bool) == true
        letter = s("letter"); letterBadge = s("letterBadge")
        addBrand = (o["addBrand"] as? Bool) == true
        fields = (o["fields"] as? [[String: Any]] ?? []).compactMap { item in
            guard let key = item["key"] as? String, let label = item["label"] as? String, let hint = item["hint"] as? String else { return nil }
            return MySizesOptional.Field(key: key, label: label, hint: hint, exampleIn: item["exampleIn"] as? String ?? "", exampleCm: item["exampleCm"] as? String ?? "")
        }
        self.text = text
    }

    var savedID: String? { saved?["id"] as? String }
}

// MARK: The scanner's state

@MainActor
final class ScanModel: ObservableObject {
    enum Road { case live, photo, cameraOff }

    @Published private(set) var road: Road = .photo
    @Published private(set) var result: ScanResult?
    /// The result sheet over the camera (an answer, a question, "Not a bra", or "Couldn't read this tag").
    @Published var sheetUp = false
    @Published private(set) var couldNotRead = false
    @Published var typing = false
    @Published var lightOn = false
    @Published private(set) var savedIDs: Set<String> = []
    @Published var choosingPhoto = false
    @Published var takingPhoto = false
    /// Phase 541: the engine gave nothing at all (its script not loaded, or a throw), the one failure "Something went
    /// wrong" is for now; every tag whose brand and size were read is answered (ios/scannerFixes541.test.js).
    @Published private(set) var failed = false
    /// Phase 541: each ask is numbered, and only the latest one's answer is shown: a camera read answered after a newer one
    /// was asked (or after "Scan another") is dropped.
    private var asked = 0
    /// Phase 541: a choice that still needs the camera (two brands in view, no size read yet) sends the sheet down with
    /// her choice kept, where closing it would start the next tag from nothing.
    private var keepOnClose = false

    private var lines: [String] = []
    private var choices = ScanChoices()
    /// Phase 520 (the 1.1.0 audit, F6.2): the brand and size she typed, kept, so a question's choice or her hips saved is
    /// asked about the tag she typed. typed() kept neither, so the engine was asked with no tag and the sheet went blank.
    private var typedTag: (brand: ScanBrand, size: String)?
    /// Phase 520 (F6.3; RULEBOOK words N19): a typed size it couldn't read, said in the typed form.
    @Published private(set) var typedMessage: String?
    /// Phase 541 (Dan's mockup 4): "My brand isn't here" with no size typed, kept so "Change" and her hips saved are asked
    /// about the same brand.
    private var unknownTag: ScanBrand?
    /// Phase 541 (Dan's mockup 2): "Change" opened today's list, "What are you holding?".
    @Published var changing = false
    private var asking: Task<Void, Never>?
    private var waiting: Task<Void, Never>?
    private var announced: String?
    private var brandNames: [String] = []
    let today = ScannedToday.shared

    /// Her saved measurements (the extension's JSON), or nil.
    var saved: String? { ShopStorage.shared.get("local", ["measurements"])["measurements"] }
    var hasMeasurements: Bool { saved != nil }
    var now: Double { ScannedToday.clock() }

    /// Which road this phone takes: live where VisionKit can, the photo road where it can't, or camera off.
    func start() async {
        today.clearIfNewDay()
        savedIDs = Set((ShopStorage.shared.savedBras?.entries() ?? []).map(\.id))
        #if DEBUG
        if let standIn = ScanStandIn.launchLines {
            road = .photo
            await read(standIn)
            return
        }
        #endif
        if ScanDevice.access == .notAsked, ScanDevice.hasCamera { _ = await ScanDevice.askForCamera() }
        if ScanDevice.access == .off, ScanDevice.hasCamera {
            road = .cameraOff
        } else if ScanDevice.canScanLive, ScanDevice.mayScanLive {
            road = .live
            waitForARead()
        } else {
            road = .photo
        }
    }

    /// "After about ten seconds with nothing read": the typed fallback.
    private func waitForARead() {
        waiting?.cancel()
        waiting = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 10_000_000_000)
            // Nothing read at all: a size or a brand found keeps the camera going, with its hint.
            guard !Task.isCancelled, let self, !self.sheetUp, (self.result?.chips ?? []).isEmpty else { return }
            self.couldNotRead = true
            self.sheetUp = true
        }
    }

    /// Lines the camera (or a photo, or the stand-in) read: each kept once, and the tag read again.
    func read(_ more: [String]) async {
        guard !sheetUp || result?.kind == "reading" else { return }
        var changed = false
        for line in more where !lines.contains(line) {
            lines.append(line)
            changed = true
        }
        if lines.count > 200 { lines.removeFirst(lines.count - 200) }
        guard changed || result == nil else { return }
        await ask()
    }

    /// Phase 541: set by a choice in the sheet or her measurements saved there, so their answer is never taken for a
    /// camera read's.
    private var answeringChoice = false

    private func ask() async {
        let fromCamera = !answeringChoice
        answeringChoice = false
        guard let saved else {
            result = nil
            return
        }
        asked += 1
        let number = asked
        let answer: ScanResult?
        if let unknownTag {
            // Phase 541 (Dan's mockup 4): a brand we don't carry, with her pick under "Change" and her hips once saved.
            answer = await MySizesEngine.shared.scanUnknownBrand(saved: saved, brand: unknownTag, choices: choices, now: now)
        } else if let typedTag {
            // Phase 520 (F6.2): the typed tag, with the choices made since.
            answer = await MySizesEngine.shared.scanTyped(saved: saved, brand: typedTag.brand, size: typedTag.size, choices: choices, now: now)
        } else {
            answer = await MySizesEngine.shared.scan(saved: saved, lines: lines, choices: choices, now: now)
        }
        // Phase 541: an older ask's answer, arriving after a newer one was asked, is never shown.
        guard number == asked else { return }
        show(answer, fromCamera: fromCamera && typedTag == nil && unknownTag == nil)
    }

    /// Phase 541 (Dan's mockup 2, 2026-12-05): a pick in "Change" answers the tag again as that garment; nothing else
    /// changes (the tag, the brand and her other answers are kept).
    func change(garment: String) async {
        choices.garment = garment
        changing = false
        answeringChoice = true
        await ask()
    }

    /// Phase 541 (Dan's mockup 4): "Ask us to add this brand", her own mail app's address, as "Report a wrong answer" opens
    /// it. The app sends nothing.
    func addBrandMail() async -> URL? {
        guard let result, result.addBrand else { return nil }
        return await MySizesEngine.shared.scanAddBrandMail(answer: result.text)
    }

    private func show(_ answer: ScanResult?, fromCamera: Bool = false) {
        // Phase 541 (RULEBOOK words N20): the engine gave nothing at all, the one real failure: "Something went wrong".
        guard let answer else {
            waiting?.cancel()
            // The last answer goes too, so no chip of it stands over the words.
            result = nil
            failed = true
            typing = false
            couldNotRead = false
            sheetUp = true
            return
        }
        // Phase 541: a camera read answered after the sheet went up never replaces its answer with an unfinished one.
        if answer.kind == "reading", sheetUp, !typing, fromCamera { return }
        if answer.kind == "reading", sheetUp, !typing, !couldNotRead, typedTag == nil {
            // Phase 541: her choice still needs the camera (two brands in view, no size read yet): back to the camera, with
            // her choice kept and the hint saying what it found.
            result = answer
            keepOnClose = true
            sheetUp = false
            return
        }
        result = answer
        if answer.kind != "reading" {
            waiting?.cancel()
            couldNotRead = false
            failed = false
            sheetUp = true
            if answer.kind == "answer" { kept(answer) }
            if let words = answer.accessibility ?? answer.line, announced != words {
                announced = words
                UIAccessibility.post(notification: .announcement, argument: words)
            }
        }
    }

    /// An answer goes in "Scanned today".
    private func kept(_ answer: ScanResult) {
        guard let brand = answer.brand, let tag = answer.tagPrinted, let row = answer.row else { return }
        var savedText: String?
        if let saved = answer.saved, let data = try? JSONSerialization.data(withJSONObject: saved, options: [.sortedKeys]) {
            savedText = String(data: data, encoding: .utf8)
        }
        today.add(ScannedTag(id: answer.savedID ?? "\(now)", brand: brand, tag: tag, row: row, badge: answer.badge, tone: answer.tone, at: now, saved: savedText))
    }

    /// She picked an option in a question.
    func choose(_ option: ScanOption) async {
        switch result?.question {
        case "brand":
            choices.brand = option.value.hasPrefix("unrecorded:") ? ScanBrand(id: nil, name: String(option.value.dropFirst("unrecorded:".count)))
                : ScanBrand(id: option.value, name: option.label)
        case "size": choices.size = option.value
        case "style": choices.style = option.value
        case "isBra": choices.isBra = option.value == "yes"
        case "base": choices.base = option.value
        case "garment": choices.garment = option.value
        default: break
        }
        answeringChoice = true
        await ask()
    }

    // MARK: Phase 513 (SU-11), the Beta

    /// "Show my size" under "Add your hips to size this": her measurements saved with it, as the form saves them, then
    /// the tag answered again; the form's message where it is refused.
    func addMeasurements(_ typed: [String: String]) async -> String? {
        // Phase 520 (known item 4; RULEBOOK words N20): no answer to finish is said, never read as done with nothing shown.
        guard let saved, let result, result.kind == "ask" else { return ScanSheetWords.somethingWrong }
        let entry = await MySizesEngine.shared.scanAddMeasurements(saved: saved, typed: typed, keys: result.missing)
        guard let measurements = entry.saved else { return entry.message }
        ShopStorage.shared.set("local", ["measurements": measurements])
        answeringChoice = true
        await ask()
        return nil
    }

    /// "Report a wrong answer": the mail for the answer shown, her measurements only where she ticked the box.
    /// (`beta` names the swim and underwear answers, Good Match at most, 509.8; Phase 541 took "Beta" off the screen.)
    func reportMail(includeMeasurements: Bool) async -> URL? {
        guard let result, result.beta else { return nil }
        return await MySizesEngine.shared.scanReport(answer: result.text, saved: includeMeasurements ? saved : nil, includeMeasurements: includeMeasurements)
    }

    /// "Scan another" (or "Scan again"): the next tag, from nothing.
    func scanAnother() {
        lines = []
        choices = ScanChoices()
        typedTag = nil
        unknownTag = nil
        changing = false
        typedMessage = nil
        result = nil
        // Phase 541: a failure is the last tag's, and an answer still on its way is for the last tag too.
        failed = false
        keepOnClose = false
        asked += 1
        couldNotRead = false
        typing = false
        sheetUp = false
        announced = nil
        if road == .live { waitForARead() }
    }

    /// "Type the brand and size", and "Show my size".
    func typed(brand: ScanBrand, size: String) async {
        guard let saved else { return }
        choices = ScanChoices()
        lines = []
        typedTag = (brand, size)
        unknownTag = nil
        changing = false
        typedMessage = nil
        failed = false
        asked += 1
        let number = asked
        let answer = await MySizesEngine.shared.scanTyped(saved: saved, brand: brand, size: size, choices: choices, now: now)
        guard number == asked else { return }
        if let answer, answer.kind == "reading", answer.size == nil {
            // Phase 520 (F6.3; N19): no size read in what she typed: the form stays, with what she typed, and says so.
            typedTag = nil
            let message = ScanSheetWords.typedUnread.replacingOccurrences(of: "{size}", with: size.trimmingCharacters(in: .whitespaces))
            typedMessage = message
            typing = true
            UIAccessibility.post(notification: .announcement, argument: message)
            return
        }
        typing = false
        show(answer)
    }

    /// Phase 541 (Dan's store test, 2026-12-05: "My brand isn't here" did nothing): a brand that isn't on the list leads to
    /// her Measured Size at it. With a size typed, the typed answer, as "Show my size" gives it; with none yet, Dan's
    /// mockup 4 (his pick, 2026-12-05: Fair Match, "We don't have [Brand]'s size chart yet.", "Ask us to add this brand").
    func unknownBrand(name: String, size: String) async {
        let brand = ScanBrand(id: nil, name: name.trimmingCharacters(in: .whitespaces))
        guard saved != nil, !brand.name.isEmpty else { return }
        if !size.trimmingCharacters(in: .whitespaces).isEmpty {
            await typed(brand: brand, size: size)
            return
        }
        choices = ScanChoices()
        lines = []
        typedTag = nil
        unknownTag = brand
        changing = false
        typedMessage = nil
        failed = false
        answeringChoice = true
        // The typed form stays until the answer is in (the pre-run review's finding 4): with it put away first, the sheet
        // drew the last reading for a moment, which has no screen of its own.
        await ask()
        typing = false
    }

    /// A photo she took or chose: read on the phone, then let go.
    func readPhoto(_ image: UIImage?) async {
        guard let image else { return }
        if brandNames.isEmpty { brandNames = await MySizesEngine.shared.scanBrandNames() }
        let found = await ScanStill.lines(in: image, brandNames: brandNames)
        lines = []
        await read(found)
        if result == nil || result?.kind == "reading" {
            couldNotRead = true
            sheetUp = true
        }
    }

    /// The sheet went down (Done, a swipe, or for the photo picker): the next tag starts from nothing, and a photo
    /// picker asked for from the sheet opens once the sheet has gone.
    private var pickerAfterSheet = false

    func sheetClosed() {
        // Phase 541: the sheet went down for the camera to read on, with her choice kept.
        if keepOnClose {
            keepOnClose = false
            if road == .live { waitForARead() }
            return
        }
        scanAnother()
        if pickerAfterSheet {
            pickerAfterSheet = false
            choosingPhoto = true
        }
    }

    func choosePhotoFromSheet() {
        pickerAfterSheet = true
        sheetUp = false
    }

    func setLight(_ on: Bool) {
        lightOn = on
        ScanLight.set(on)
    }

    // MARK: Saved

    func isSaved(_ id: String?) -> Bool { id.map(savedIDs.contains) ?? false }

    /// The heart: saved to Saved bras with no web address, or taken out again.
    func toggleSave(entry: [String: Any]?) {
        if let ids = ScanSaving.toggle(entry: entry) { savedIDs = ids }
    }

    func toggleSave(_ tag: ScannedTag) {
        if let ids = ScanSaving.toggle(tag) { savedIDs = ids }
    }
}

/// The heart on a scanned tag, in the scanner's sheet, its "Scanned today" list and (Phase 541, Dan's mockup 3) Saved's
/// "Scanned today" group: saved to Saved bras with no web address, or taken out again.
@MainActor
enum ScanSaving {
    /// Saved or taken out; the ids saved now, or nil where there was nothing to save.
    @discardableResult static func toggle(entry: [String: Any]?) -> Set<String>? {
        guard let entry, let id = entry["id"] as? String, let list = ShopStorage.shared.savedBras else { return nil }
        if list.entries().contains(where: { $0.id == id }) {
            list.remove(id: id)
        } else if let bra = SavedBra(entry), list.add(bra) == .saved {
            // Saved.
        }
        let ids = Set(list.entries().map(\.id))
        NotificationCenter.default.post(name: SavedBrasModel.didChange, object: nil)
        return ids
    }

    @discardableResult static func toggle(_ tag: ScannedTag) -> Set<String>? {
        guard let text = tag.saved, let object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return nil }
        return toggle(entry: object)
    }
}

/// Phase 520 (the 1.1.0 audit; RULEBOOK "1.1.0 audit fixes: words" N19 and N20): the scanner sheet's two lines, word for
/// word, as ios/scan/answers.js SCAN_WORDS has them (Fix B's constants; ios/appFixes520.test.js checks they match).
enum ScanSheetWords {
    /// Dan, 2026-11-24: the European example dropped (typed, 75E reads at 4 of 184 brands), here and in the field.
    static let typedUnread = "Couldn't read \"{size}\" as a size. Type it as the tag shows it, such as 34DD or M."
    static let somethingWrong = "Something went wrong. Scan or type the tag again."
    /// Phase 541, Dan's picks (ANSWERS_541_PICKS.md, 2026-12-05), as ios/scan/answers.js SCAN_WORDS has them: mockup 2's
    /// two words and mockup 4's button (the engine gives the rest of each answer's words).
    static let readAs = "Read as:"
    static let change = "Change"
    static let addBrand = "Ask us to add this brand"
}

/// Phase 485: Home's NEW badge (Dan's answer 2, "with its NEW badge, as drawn"), until she first opens the scanner,
/// remembered with the Shop home's stores (ShopPlaces), so "Delete my saved data" brings it back.
enum ScanNewBadge {
    @MainActor static var shows: Bool { ShopPlaces.shared.scannerIsNew }
    @MainActor static func opened() { ShopPlaces.shared.openedScanner() }
}

// MARK: The screens

struct ScanView: View {
    @ObservedObject var mySizes: MySizesModel
    @StateObject private var model = ScanModel()
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var addingMeasurements = false

    /// Phase 520 (the 1.1.0 audit, known item 2): the sheet full height on the iPad, whose medium height cut its last link
    /// in half ("Report a wrong answer", "Scanned today (1)"), and at the accessibility text sizes on the iPhone.
    private var sheetFull: Bool { horizontalSizeClass == .regular || typeSize.isAccessibilitySize }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if !model.hasMeasurements {
                noMeasurements
            } else {
                switch model.road {
                case .live:
                    ScanLiveView(running: !model.sheetUp) { lines in Task { await model.read(lines) } }
                        .ignoresSafeArea()
                        .accessibilityHidden(true)
                    cameraChrome
                case .photo:
                    photoRoad
                case .cameraOff:
                    cameraOff
                }
            }
        }
        .task { await model.start() }
        .onAppear { ScanNewBadge.opened() }
        .onDisappear { if model.lightOn { model.setLight(false) } }
        .sheet(isPresented: $model.sheetUp, onDismiss: { model.sheetClosed() }) {
            ScanSheet(model: model, close: { dismiss() })
                .presentationDetents(sheetFull ? [.large] : [.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $model.choosingPhoto) {
            ScanPhotoPicker { image in
                model.choosingPhoto = false
                Task { await model.readPhoto(image) }
            }
        }
        .fullScreenCover(isPresented: $model.takingPhoto) {
            ScanTakePhoto { image in
                model.takingPhoto = false
                Task { await model.readPhoto(image) }
            }
            .ignoresSafeArea()
        }
        .sheet(isPresented: $addingMeasurements) {
            MySizesFormView(model: mySizes)
        }
        .accessibilityIdentifier("scanView")
    }

    /// The close button, the title and the light, over the camera; the hint at the foot.
    private var cameraChrome: some View {
        VStack(spacing: 0) {
            HStack {
                roundButton("xmark", label: "Close", id: "scanClose") { dismiss() }
                Spacer()
                Text("Scan a tag")
                    .font(.headline)
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.6), radius: 3, y: 1)
                    .accessibilityAddTraits(.isHeader)
                Spacer()
                if ScanLight.available {
                    roundButton(model.lightOn ? "flashlight.on.fill" : "flashlight.off.fill", label: "Light", id: "scanLight") { model.setLight(!model.lightOn) }
                        .accessibilityValue(model.lightOn ? "On" : "Off")
                } else {
                    Color.clear.frame(width: 44, height: 44)
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 8)
            Spacer()
            hint
                .padding(12)
        }
    }

    private func roundButton(_ symbol: String, label: String, id: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 44, height: 44)
                .background(Circle().fill(.black.opacity(0.45)))
        }
        .accessibilityLabel(label)
        .accessibilityIdentifier(id)
    }

    /// The hint panel: what to point at, and what was found so far.
    private var hint: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let reading = model.result, reading.kind == "reading", !reading.chips.isEmpty {
                HStack(spacing: 8) {
                    ForEach(reading.chips, id: \.self) { chip in
                        let waiting = chip.hasSuffix("not yet")
                        Text(chip)
                            .font(.footnote.weight(.semibold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 4)
                            .background(Capsule().fill(waiting ? Theme.blush : Theme.rose.opacity(0.18)))
                            .foregroundStyle(Theme.ink)
                    }
                }
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("scanFound")
            }
            let reading = model.result?.kind == "reading" ? model.result : nil
            WholeWords(reading?.title ?? (AppFlags.swimUnderwear ? ScanBetaWords.hint : "Point at the brand's tag or the size label inside the band."))
                .font(.headline)
                .foregroundStyle(Theme.ink)
            WholeWords(reading?.detail ?? "Not the store's price ticket: it doesn't name the brand.")
                .font(.subheadline)
                .foregroundStyle(Theme.soft)
            Button {
                model.typing = true
                model.sheetUp = true
            } label: {
                WholeWords("Type the brand and size", alignment: .center)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.rose)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .accessibilityIdentifier("scanTypeIt")
        }
        .padding(16)
        .frame(maxWidth: 560)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Theme.panel))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("scanHint")
    }

    /// The photo road: an iPad or camera that can't scan live, and the simulator.
    private var photoRoad: some View {
        card(eyebrow: "Scan a tag", line: AppFlags.swimUnderwear ? ScanBetaWords.hint : "Point at the brand's tag or the size label inside the band.", id: "scanPhotoRoad") {
            if ScanDevice.hasCamera {
                primary("Take a photo of the tag", symbol: "camera", id: "scanTakePhoto") { model.takingPhoto = true }
            }
            secondary("Choose a photo of a tag", id: "scanChoosePhoto") { model.choosingPhoto = true }
            secondary("Type the brand and size", id: "scanTypeIt") {
                model.typing = true
                model.sheetUp = true
            }
        }
    }

    private var cameraOff: some View {
        card(eyebrow: "Camera access is off", line: "Turn it on in Settings to scan tags, or type the brand and size.", id: "scanCameraOff") {
            primary("Open Settings", symbol: "gear", id: "scanOpenSettings") {
                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
            }
            secondary("Choose a photo of a tag", id: "scanChoosePhoto") { model.choosingPhoto = true }
            secondary("Type the brand and size", id: "scanTypeIt") {
                model.typing = true
                model.sheetUp = true
            }
        }
    }

    private var noMeasurements: some View {
        // Phase 520 (RULEBOOK words E33): the eyebrow kept; the line says what she does next, with no explaining.
        card(eyebrow: "Add your measurements first", line: "Then scan a tag to see if it's your size.", id: "scanNoMeasurements") {
            primary("Add measurements", symbol: "ruler", id: "scanAddMeasurements") { addingMeasurements = true }
        }
        .onChange(of: addingMeasurements) { _, open in
            if !open { Task { await model.start() } }
        }
    }

    /// A screen of the app's own, over the dark camera: Close, the title, and one card.
    private func card<Content: View>(eyebrow: String, line: String, id: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(spacing: 0) {
            HStack {
                Button("Close") { dismiss() }
                    .foregroundStyle(Theme.rose)
                    .accessibilityIdentifier("scanClose")
                Spacer()
                Text("Scan a tag").font(.headline).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                Color.clear.frame(width: 50, height: 1)
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 44)
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    WholeWords(eyebrow).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft)
                    WholeWords(line).foregroundStyle(Theme.ink)
                    content()
                }
                .padding(16)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
                .padding(18)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
        }
        .background(Theme.page.ignoresSafeArea())
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier(id)
    }
}

/// A full-width button in the band's colours.
@ViewBuilder func primary(_ title: String, symbol: String? = nil, id: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        HStack(spacing: 8) {
            if let symbol { Image(systemName: symbol).accessibilityHidden(true) }
            WholeWords(title, alignment: .center)
        }
        .font(.body.weight(.bold))
        .foregroundStyle(Theme.cream)
        .frame(maxWidth: .infinity, minHeight: 52)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.band))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(title)
    .accessibilityIdentifier(id)
}

/// A full-width outlined button.
@ViewBuilder func secondary(_ title: String, id: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        WholeWords(title, alignment: .center)
            .font(.body.weight(.bold))
            .foregroundStyle(Theme.rose)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.rose, lineWidth: 1.5))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(title)
    .accessibilityIdentifier(id)
}

/// The sheet over the camera: an answer, a question, "Not a bra", or the typed fallback.
struct ScanSheet: View {
    @ObservedObject var model: ScanModel
    var close: () -> Void
    @ObservedObject private var today = ScannedToday.shared

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    // Phase 520 (the 1.1.0 audit, known item 2): the tag's chip in the sheet's own content, whole, where it
                    // wraps; in the toolbar, iOS drew it as "…" (at the largest text on the iPhone, and on the iPad at every size).
                    if let chip = model.result?.chip, !model.typing, !model.couldNotRead {
                        Text(chip)
                            .font(.footnote)
                            .foregroundStyle(Theme.soft)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 4)
                            .background(Capsule().fill(Theme.blush))
                            .accessibilityIdentifier("scanChip")
                    }
                    // Phase 541 (Dan's mockup 2, 2026-12-05): what the scanner read the tag as, and "Change", under the chip.
                    if let result = model.result, result.kind == "answer", result.canChange, let kind = result.readAs,
                       !model.failed, !model.typing, !model.couldNotRead, !model.changing {
                        readAsRow(kind)
                    }
                    if model.failed {
                        // Phase 541: the engine gave nothing at all, the one failure left for these words.
                        somethingWrong
                    } else if model.typing || model.couldNotRead {
                        ScanTypedForm(model: model, couldNotRead: model.couldNotRead && !model.typing)
                    } else if model.changing, let result = model.result {
                        // Phase 541 (Dan's mockup 2): today's list, "What are you holding?"; a pick answers the tag again.
                        ScanChangeList(model: model, current: result.readAs)
                    } else if let result = model.result {
                        switch result.kind {
                        case "answer": answer(result)
                        case "question": question(result)
                        case "notABra": notABra(result)
                        case "ask": ScanAskPiece(model: model, result: result)
                        // Phase 520 (the 1.1.0 audit, F6.2 and known item 4; RULEBOOK words N20): never a blank sheet.
                        default: somethingWrong
                        }
                    }
                }
                .padding(.horizontal, 18)
                .padding(.bottom, 18)
                .frame(maxWidth: 600)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.page)
            .navigationTitle("Scan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { close() }
                        .foregroundStyle(Theme.rose)
                        .accessibilityIdentifier("scanDone")
                }
            }
        }
        .accessibilityIdentifier("scanSheet")
    }

    /// Phase 541 (Dan's mockup 2): "Read as: Underwear · Change".
    private func readAsRow(_ kind: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            (Text(ScanSheetWords.readAs).foregroundColor(Theme.soft) + Text(" \(kind)").bold().foregroundColor(Theme.ink))
                .font(.subheadline)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(ScanSheetWords.readAs) \(kind)")
                .accessibilityIdentifier("scanReadAs")
            Text("\u{00B7}").font(.subheadline).foregroundStyle(Theme.soft).accessibilityHidden(true)
            Button(ScanSheetWords.change) { model.changing = true }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.rose)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
                .accessibilityIdentifier("scanChange")
        }
    }

    /// Phase 520 (N20): "Something went wrong. Scan or type the tag again." where the sheet would have nothing to show, and
    /// "Scan again", which starts the next tag from nothing.
    private var somethingWrong: some View {
        VStack(alignment: .leading, spacing: 10) {
            WholeWords(ScanSheetWords.somethingWrong)
                .foregroundStyle(Theme.ink)
                .accessibilityIdentifier("scanSomethingWrong")
            Button("Scan again") { model.scanAnother() }
                .font(.body.weight(.semibold))
                .foregroundStyle(Theme.rose)
                .frame(maxWidth: .infinity, minHeight: 44)
                .accessibilityIdentifier("scanSomethingWrongAgain")
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
    }

    /// Phase 541 (Dan's mockup 1A): the verdict's colours, as the mockup drew them (the badges' warn and Best Match tones).
    private static let verdictNot = Color(light: 0x804A43, dark: 0xF6C6BE)
    private static let verdictYes = Color(light: 0x237652, dark: 0x2E8159)

    private func answer(_ r: ScanResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 6) {
                if let verdict = r.verdict {
                    // Phase 541, Dan's pick for mockup 1 (option A, 2026-12-05): "You're holding: 36D (Wacoal)", the verdict
                    // large, then "Look for" and her size with its badge, reason and line; her size has no "Look for".
                    if let holding = r.holding {
                        WholeWords(holding).font(.subheadline).foregroundStyle(Theme.soft).accessibilityIdentifier("scanHolding")
                    }
                    WholeWords(verdict)
                        .font(Theme.heading(34))
                        .foregroundStyle(r.relation == "another" ? Self.verdictNot : Self.verdictYes)
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityIdentifier("scanVerdict")
                    if let lookFor = r.lookFor, let big = r.big {
                        Divider().padding(.vertical, 4)
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(lookFor)
                                .font(.title3.weight(.semibold))
                                .foregroundStyle(Theme.soft)
                                .accessibilityIdentifier("scanLookFor")
                            Text(big)
                                .font(Theme.heading(44))
                                .foregroundStyle(Theme.rose)
                                .accessibilityIdentifier("scanBig")
                        }
                    }
                } else {
                    if let eyebrow = r.eyebrow {
                        // Phase 541 (Dan, 2026-12-05): no "Beta" chip beside it any more; the rule behind it stays (509.8).
                        WholeWords(eyebrow).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft)
                    }
                    if let big = r.big {
                        Text(big)
                            .font(Theme.heading(44))
                            .foregroundStyle(Theme.ink)
                            .accessibilityIdentifier("scanBig")
                    }
                }
                if let own = r.own, r.big != nil, own != r.big, r.verdict == nil || r.lookFor != nil {
                    WholeWords("Your \(own)").font(.subheadline).foregroundStyle(Theme.soft)
                }
                if let badge = r.badge {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        MySizesBadge(text: badge, tone: r.tone ?? "uncertain")
                        if let reason = r.reason { WholeWords(reason).font(.subheadline).foregroundStyle(Theme.soft) }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("scanBadge")
                }
                if let letter = r.letter {
                    // Phase 541 (Dan's mockup 4): "Letter sizes: M", with its badge, as My sizes says it.
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        WholeWords(letter).font(.subheadline).foregroundStyle(Theme.soft)
                        if let badge = r.letterBadge { MySizesBadge(text: badge, tone: "uncertain") }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("scanLetter")
                }
                if let line = r.line {
                    WholeWords(line).foregroundStyle(Theme.ink).accessibilityIdentifier("scanLine")
                }
                if let tip = r.tip {
                    WholeWords(tip)
                        .font(.subheadline)
                        .foregroundStyle(Theme.soft)
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.blush))
                        .accessibilityIdentifier("scanTip")
                }
                if let why = r.why, let title = r.whyTitle {
                    DisclosureGroup {
                        WholeWords(why).font(.subheadline).foregroundStyle(Theme.soft)
                    } label: {
                        Text("Why \(title)?").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.rose)
                    }
                    .accessibilityIdentifier("scanWhy")
                }
            }
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("scanAnswer")
            // Phase 541 (Dan's mockup 4): a brand we don't carry: "Ask us to add this brand", outlined, above Scan another.
            if r.addBrand { ScanAddBrandButton(model: model) }
            // Phase 541: Save only where there is something to save (her Measured Size at a brand she typed has no tag).
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 10) {
                    if r.saved != nil { saveButton(r) }
                    scanAnotherButton
                }
                VStack(spacing: 10) {
                    if r.saved != nil { saveButton(r) }
                    scanAnotherButton
                }
            }
            if r.beta { ScanReportButton(model: model) }
            todayLink
        }
    }

    private func saveButton(_ r: ScanResult) -> some View {
        let saved = model.isSaved(r.savedID)
        return Button { model.toggleSave(entry: r.saved) } label: {
            HStack(spacing: 6) {
                Image(systemName: saved ? "heart.fill" : "heart").accessibilityHidden(true)
                Text(saved ? "Saved" : "Save")
            }
            .font(.body.weight(.bold))
            .foregroundStyle(Theme.rose)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.rose, lineWidth: 1.5))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(saved ? "Saved" : "Save")
        .accessibilityIdentifier("scanSave")
    }

    private var scanAnotherButton: some View {
        primary("Scan another", symbol: "camera.viewfinder", id: "scanAnother") { model.scanAnother() }
    }

    private var todayLink: some View {
        NavigationLink {
            ScannedTodayView(model: model)
        } label: {
            WholeWords("Scanned today (\(today.tags.count))", alignment: .center)
                .font(.body.weight(.semibold))
                .foregroundStyle(Theme.rose)
                .frame(maxWidth: .infinity, minHeight: 44)
        }
        .accessibilityIdentifier("scanToday")
    }

    private func question(_ r: ScanResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 8) {
                if let eyebrow = r.eyebrow { WholeWords(eyebrow).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft) }
                if let title = r.title { WholeWords(title).font(Theme.heading(28)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader) }
                if let line = r.line { WholeWords(line).foregroundStyle(Theme.ink) }
                ForEach(r.options) { option in
                    Button { Task { await model.choose(option) } } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            WholeWords(option.label).font(.body.weight(.semibold)).foregroundStyle(Theme.ink)
                            if let detail = option.detail { WholeWords(detail).font(.subheadline).foregroundStyle(Theme.soft) }
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.panel))
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line, lineWidth: 1.5))
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("scanOption-\(option.value)")
                }
            }
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("scanQuestion")
            Button { model.typing = true } label: {
                WholeWords("Type the brand and size", alignment: .center)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.rose)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .accessibilityIdentifier("scanTypeIt")
        }
    }

    private func notABra(_ r: ScanResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 6) {
                WholeWords(r.eyebrow ?? "Not a bra").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft)
                if let line = r.line { WholeWords(line).foregroundStyle(Theme.ink) }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("scanNotABra")
            scanAnotherButton
        }
    }
}

/// Phase 513 (RULEBOOK 512.10): "Report a wrong answer", opening her own mail app with the answer's words; her
/// measurements only where she ticks "Add my measurements" first, as "Report a wrong size" does. No photo, ever.
struct ScanReportButton: View {
    @ObservedObject var model: ScanModel
    @Environment(\.openURL) private var openURL
    @State private var includeMeasurements = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                Task {
                    if let url = await model.reportMail(includeMeasurements: includeMeasurements) { openURL(url) }
                }
            } label: {
                WholeWords(ScanBetaWords.report, alignment: .center)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.rose)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("scanReport")
            Toggle(isOn: $includeMeasurements) {
                WholeWords(ScanBetaWords.addMyMeasurements)
                    .font(.subheadline)
                    .foregroundStyle(Theme.soft)
            }
            .tint(Theme.rose)
            .accessibilityIdentifier("scanReportMeasurements")
        }
        .padding(.horizontal, 4)
    }
}

/// Phase 541 (Dan's mockup 4, approved as drawn, 2026-12-05): "Ask us to add this brand", opening her own mail app the way
/// "Report a wrong answer" does (To support, Subject "A brand to add", today's report lines). The app sends nothing; she
/// sends it or not, so App Privacy stays "Data Not Collected".
struct ScanAddBrandButton: View {
    @ObservedObject var model: ScanModel
    @Environment(\.openURL) private var openURL

    var body: some View {
        secondary(ScanSheetWords.addBrand, id: "scanAddBrand") {
            Task {
                if let url = await model.addBrandMail() { openURL(url) }
            }
        }
    }
}

/// Phase 541 (Dan's mockup 2, 2026-12-05): "Change", today's list, headed "What are you holding?", its five choices; a pick
/// answers the tag again as that garment, nothing else changes. The kind it was read as is ticked.
struct ScanChangeList: View {
    @ObservedObject var model: ScanModel
    let current: String?

    private let options: [(label: String, value: String, kind: String)] = [
        (ScanBetaWords.aBra, "bra", "Bra"), (ScanBetaWords.aSwimTop, "swim_top", "Swim top"), (ScanBetaWords.aSwimBottom, "swim_bottom", "Swim bottom"),
        (ScanBetaWords.aOnePiece, "one_piece", "One-piece"), (ScanBetaWords.underwear, "underwear", "Underwear"),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            WholeWords(ScanBetaWords.whatHolding).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft).accessibilityAddTraits(.isHeader)
            ForEach(options, id: \.value) { option in
                let on = option.kind == current
                Button { Task { await model.change(garment: option.value) } } label: {
                    HStack {
                        WholeWords(option.label).font(.body.weight(.semibold)).foregroundStyle(Theme.ink)
                        Spacer()
                        if on { Image(systemName: "checkmark").foregroundStyle(Theme.rose).accessibilityHidden(true) }
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.panel))
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(on ? Theme.rose : Theme.line, lineWidth: 1.5))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(on ? .isSelected : [])
                .accessibilityIdentifier("scanChangeOption-\(option.value)")
            }
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("scanChangeList")
    }
}

/// Phase 513 (RULEBOOK 512.10): "Add your hips to size this" in the sheet, the approved piece: its heading, each box with
/// its form line, and "Show my size", which saves the measurement as the form does and answers the tag.
struct ScanAskPiece: View {
    @ObservedObject var model: ScanModel
    let result: ScanResult
    @State private var values: [String: String] = [:]
    @State private var message: String?
    @FocusState private var focused: String?

    private var unitWord: String {
        guard let saved = model.saved, let o = try? JSONSerialization.jsonObject(with: Data(saved.utf8)) as? [String: Any] else { return "in" }
        return (o["unit"] as? String) == "cm" ? "cm" : "in"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            WholeWords(result.title ?? "").font(.headline).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
            ForEach(result.fields, id: \.key) { field in
                VStack(alignment: .leading, spacing: 4) {
                    WholeWords(field.hint).font(.subheadline).foregroundStyle(Theme.soft)
                    HStack(spacing: 6) {
                        TextField(field.label, text: Binding(get: { values[field.key] ?? "" }, set: { values[field.key] = $0 }),
                                  prompt: Text(unitWord == "cm" ? field.exampleCm : field.exampleIn))
                            .keyboardType(.decimalPad)
                            .focused($focused, equals: field.key)
                            // Phase 520 (the 1.1.0 audit, known item 5): the keyboard's own Return answers, as "Show my
                            // size" does (the iPad's keyboard has one); a tap on the button with the keyboard up went to the
                            // system on the iPad (run 2) and the button never ran.
                            .submitLabel(.done)
                            .onSubmit { submit() }
                            .font(.title3.weight(.semibold))
                            .accessibilityLabel(field.label)
                            .accessibilityIdentifier("scanAsk-\(field.key)")
                        Text(unitWord).foregroundStyle(Theme.muted).accessibilityHidden(true)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .background(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Theme.line, lineWidth: 1.5))
                }
            }
            if let message {
                WholeWords(message).font(.subheadline).foregroundStyle(Theme.rose).accessibilityIdentifier("scanAskMessage")
            }
            primary(result.button ?? "", id: "scanAskShow") {
                submit()
            }
            .disabled(result.fields.contains { (values[$0.key] ?? "").trimmingCharacters(in: .whitespaces).isEmpty })
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("scanAsk")
    }

    /// "Show my size", from the button or the keyboard's Return: with a box still empty, the cursor goes to it.
    private func submit() {
        if let empty = result.fields.first(where: { (values[$0.key] ?? "").trimmingCharacters(in: .whitespaces).isEmpty }) {
            focused = empty.key
            return
        }
        focused = nil
        // Phase 520 (the 1.1.0 audit, F6.7): a comma is a point, as the app's own form saves it (MySizesView).
        Task { message = await model.addMeasurements(values.mapValues { $0.replacingOccurrences(of: ",", with: ".") }) }
    }
}

/// "Couldn't read this tag", and "Type the brand and size": the brand from the translator's list, or one that isn't
/// there, and the size as the tag prints it, read as a typed size is read on the translator page.
struct ScanTypedForm: View {
    @ObservedObject var model: ScanModel
    var couldNotRead: Bool
    @State private var brandText = ""
    @State private var picked: ScanBrand?
    @State private var suggestions: [ScanBrand] = []
    @State private var sizeText = ""
    @FocusState private var field: Field?
    private enum Field { case brand, size }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 8) {
                if couldNotRead {
                    WholeWords("Couldn't read this tag").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft)
                    // Phase 513 (RULEBOOK 512.9): with the swimUnderwear flag on, the line for any tag.
                    WholeWords(AppFlags.swimUnderwear
                        ? (ScanLight.available ? ScanBetaWords.couldNotReadLine : ScanBetaWords.couldNotReadLineNoLight)
                        : (ScanLight.available
                        ? "Try the size label sewn inside the band, turn on the light, or type it."
                        : "Try the size label sewn inside the band, move to better light, or type it."))
                        .foregroundStyle(Theme.ink)
                }
                Text("Brand").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft)
                TextField("", text: $brandText)
                    .textInputAutocapitalization(.words)
                    .autocorrectionDisabled()
                    .focused($field, equals: .brand)
                    .padding(12)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line, lineWidth: 1.5))
                    .accessibilityLabel("Brand")
                    .accessibilityIdentifier("scanBrandField")
                    .onChange(of: brandText) { _, text in
                        if picked?.name != text { picked = nil }
                        Task { suggestions = text.isEmpty ? [] : await MySizesEngine.shared.scanBrands(text) }
                    }
                if picked == nil, !brandText.trimmingCharacters(in: .whitespaces).isEmpty {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(suggestions, id: \.self) { brand in
                            Button {
                                picked = brand
                                brandText = brand.name
                                field = .size
                            } label: {
                                // Phase 541: the whole row takes the tap, not only its words.
                                Text(brand.name).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                    .contentShape(Rectangle())
                            }
                            .accessibilityIdentifier("scanSuggestion-\(brand.id ?? brand.name)")
                            Divider()
                        }
                        Button {
                            // Phase 541 (Dan's store test, 2026-12-05: tapping it "did nothing"): it only picked the name and
                            // moved the cursor, its words alone took the tap, and no screen followed. Now the whole row takes
                            // the tap and leads to her Measured Size at the brand (with the size, if she typed one).
                            let name = brandText.trimmingCharacters(in: .whitespaces)
                            picked = ScanBrand(id: nil, name: name)
                            field = nil
                            Task { await model.unknownBrand(name: name, size: sizeText) }
                        } label: {
                            Text("My brand isn't here").foregroundStyle(Theme.rose).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .accessibilityIdentifier("scanBrandNotHere")
                    }
                    .padding(.horizontal, 12)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line))
                }
                Text("Size on the tag").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.soft)
                TextField("Such as 34DD or M", text: $sizeText)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .focused($field, equals: .size)
                    // Phase 520 (known item 5): the keyboard's Return shows her size, as the button does.
                    .submitLabel(.go)
                    .onSubmit { showMySize() }
                    .padding(12)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line, lineWidth: 1.5))
                    .accessibilityLabel("Size on the tag")
                    .accessibilityIdentifier("scanSizeField")
                // Phase 520 (the 1.1.0 audit, F6.3; RULEBOOK words N19): a typed size it couldn't read, said here.
                if let message = model.typedMessage {
                    WholeWords(message)
                        .font(.subheadline)
                        .foregroundStyle(Theme.rose)
                        .accessibilityIdentifier("scanTypedMessage")
                }
                primary("Show my size", id: "scanShowMySize") {
                    showMySize()
                }
                .disabled(picked == nil || sizeText.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .padding(16)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("scanTyped")
            Button("Choose a photo of a tag") { model.choosePhotoFromSheet() }
            .font(.body.weight(.semibold))
            .foregroundStyle(Theme.rose)
            .frame(maxWidth: .infinity, minHeight: 44)
            .accessibilityIdentifier("scanChoosePhoto")
            Button("Scan again") { model.scanAnother() }
                .font(.body.weight(.semibold))
                .foregroundStyle(Theme.rose)
                .frame(maxWidth: .infinity, minHeight: 44)
                .accessibilityIdentifier("scanAgain")
        }
        .onAppear { field = .brand }
    }

    /// "Show my size", from the button or the size box's Return: with no brand picked or no size, nothing yet.
    private func showMySize() {
        guard let brand = picked, !sizeText.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        Task { await model.typed(brand: brand, size: sizeText) }
    }
}

/// "Scanned today": this visit's tags, newest first, each with a heart that saves it to Saved bras.
struct ScannedTodayView: View {
    @ObservedObject var model: ScanModel
    @ObservedObject private var today = ScannedToday.shared
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        List {
            Section {
                ForEach(Array(today.tags.enumerated()), id: \.element.id) { index, tag in
                    HStack(alignment: .top, spacing: 10) {
                        VStack(alignment: .leading, spacing: 4) {
                            (Text(tag.brand).font(.headline).foregroundColor(Theme.ink) + Text(" \(tag.tag)").font(.subheadline).foregroundColor(Theme.soft))
                            HStack(spacing: 6) {
                                WholeWords(tag.row).font(.subheadline).foregroundStyle(Theme.ink)
                                if let badge = tag.badge { MySizesBadge(text: badge, tone: tag.tone ?? "uncertain") }
                            }
                        }
                        Spacer()
                        let saved = model.isSaved(tag.id)
                        Button { model.toggleSave(tag) } label: {
                            Image(systemName: saved ? "heart.fill" : "heart")
                                .foregroundStyle(Theme.rose)
                                .frame(width: 44, height: 44)
                        }
                        .buttonStyle(.borderless)
                        .accessibilityLabel(saved ? "Saved" : "Save")
                        .accessibilityIdentifier("scanTodaySave-\(index)")
                    }
                    .listRowBackground(Theme.panel)
                    .accessibilityElement(children: .contain)
                    .accessibilityIdentifier("scanTodayRow-\(index)")
                }
            } footer: {
                // Phase 520 (the 1.1.0 audit, F5.5; RULEBOOK words N14): no privacy words, true on an iPad too.
                WholeWords(AppFlags.swimUnderwear ? "Cleared at midnight. Saved items stay in Saved." : "Cleared at midnight. Saved bras stay in Saved.")
                    .accessibilityIdentifier("scanTodayFoot")
            }
            Section {
                primary("Scan a tag", symbol: "camera.viewfinder", id: "scanTodayScan") { model.scanAnother() }
                    .listRowBackground(Color.clear)
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Theme.page)
        .navigationTitle("Scanned today")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Clear") { today.clear() }
                    .foregroundStyle(Theme.rose)
                    .disabled(today.tags.isEmpty)
                    .accessibilityIdentifier("scanTodayClear")
            }
        }
        .onAppear { today.clearIfNewDay() }
        .accessibilityIdentifier("scannedToday")
    }
}

// MARK: Where it opens from (Dan's answer 2: three places)

/// Home's button, the Shop tab's row and the quick action all open the one scanner, full screen, over RootView.
@MainActor
final class ScanLauncher: ObservableObject {
    static let shared = ScanLauncher()
    @Published var open = false
    static let quickActionType = "com.measuredsize.ios.scan"
}

/// The quick action "Scan a tag" (Info.plist UIApplicationShortcutItems): from a cold start (the scene's connection
/// options) and while the app runs (the scene delegate).
final class ScanAppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if options.shortcutItem?.type == ScanLauncher.quickActionType {
            Task { @MainActor in ScanLauncher.shared.open = true }
        }
        let config = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        config.delegateClass = ScanSceneDelegate.self
        return config
    }
}

final class ScanSceneDelegate: NSObject, UIWindowSceneDelegate {
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        let ours = shortcutItem.type == ScanLauncher.quickActionType
        if ours { Task { @MainActor in ScanLauncher.shared.open = true } }
        completionHandler(ours)
    }
}
