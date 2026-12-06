// Phase 469 (Dan, 2026-11-04): the Saved tab, on iPhone and iPad (RootView; Dan's answer at
// the merge, in place of his first choice). "Save their favorite bras to come back and view
// them later, like a cart."
//
// One list with Safari's extension (ios/Shared/SavedBras.swift). Each entry is what the
// card said the day she saved it, dated: no sizing here, and no stock is ever checked. An
// entry opens its listing in the Shop tab, where the card reads it fresh as usual. Saving
// happens on the card (popup.html, the same in Safari and the Shop tab), never here.
//
// Photos: the store's own address, asked for only as a row comes on screen, with no
// referrer, in a session that keeps no cookies and no cache, so nothing of them outlasts the
// list. One that fails leaves a plain placeholder (Dan's answer 5).

import SwiftUI
import UIKit

/// The list as the app's screens see it.
@MainActor
final class SavedBrasModel: ObservableObject {
    /// The Shop tab's card changed the list (ShopBridge's "saved" call).
    static let didChange = Notification.Name("MeasuredSavedBrasChanged")

    @Published private(set) var entries: [SavedBra] = []

    private let list: SavedBras?

    init() {
        list = ShopStorage.shared.savedBras
        reload()
    }

    func reload() {
        entries = list?.entries() ?? []
    }

    func remove(_ bra: SavedBra) {
        list?.remove(id: bra.id)
        reload()
    }

    func clear() {
        list?.clear()
        reload()
    }

    /// What the tab says to a screen reader, as approved.
    /// Phase 520 (the 1.1.0 audit, F6.8 / F5.3; RULEBOOK words N3): with the swimUnderwear flag on, the tab's own name.
    var tabLabel: String {
        AppFlags.swimUnderwear ? (entries.isEmpty ? "Saved, none yet" : "Saved, \(entries.count)")
            : (entries.isEmpty ? "Saved bras, none yet" : "Saved bras, \(entries.count)")
    }

    /// When she last saved her measurements, for the entries saved before it.
    var measuredAt: Double? { ShopStorage.shared.measuredAt }
}

/// A session of the list's own for its photos: no cookies, no cache, nothing on disk.
private enum SavedPhotoSession {
    static let shared: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieAcceptPolicy = .never
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }()
}

/// One bra's photo. A row's task runs as the row comes on screen, so only rows on screen ask.
private struct SavedPhoto: View {
    let address: String
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            Theme.blush
            BraIcon(size: 28, lineWidth: 1.6)
                .foregroundStyle(Theme.rose)
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
            }
        }
        .frame(width: 64, height: 80)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        .accessibilityHidden(true)
        .task(id: address) { await load() }
    }

    private func load() async {
        guard !address.isEmpty, image == nil, !AppTestLaunch.keepsNothing || AppTestLaunch.loadsSavedPhotos,
              let url = URL(string: address), url.scheme == "https" else { return }
        // No referrer header is set on this request, and the session keeps no cookies.
        guard let (data, response) = try? await SavedPhotoSession.shared.data(for: URLRequest(url: url)),
              let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              data.count <= 8_000_000, let loaded = UIImage(data: data) else { return }
        image = loaded
    }
}

/// Phase 541 (Dan's mockup 3, 2026-12-05): Saved's new heading, his word.
enum SavedWords {
    static let heading = "Saved"
}

struct SavedBrasView: View {
    @ObservedObject var model: SavedBrasModel
    /// Phase 541 (Dan's mockup 3): the tags scanned today, the group at the top.
    @ObservedObject private var today = ScannedToday.shared
    /// Goes to the Shop tab and opens a listing there.
    var open: (URL) -> Void
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var clearArmed = false
    @State private var clearTask: Task<Void, Never>?
    /// Phase 470: the entry whose "Bought it?" is open, and her tick for the measurements.
    @State private var boughtItOpen: String?
    @State private var boughtItMeasurements = false
    @Environment(\.openURL) private var openURL

    /// Phase 520 (the 1.1.0 audit; RULEBOOK words P6): how the list works, with no privacy line (Dan's rule of 2026-11-17).
    private var whereLine: String {
        "Saved is one list for the Measured Size app and Safari."
    }

    /// Phase 513 (RULEBOOK 512.3): with the swimUnderwear flag on, the popup's own flag-on line.
    private var emptyLine: String {
        AppFlags.swimUnderwear ? "Nothing saved yet. Open a bra, swimsuit or underwear, then tap Save on its card, and it will wait here."
            : "Nothing saved yet. Open a bra, then tap Save on its card, and it will wait here."
    }

    /// Phase 520 (F5.4's app half; RULEBOOK words N3): "this item's details" with the flag on, as the popup's (N2).
    private var boughtItLead: String {
        AppFlags.swimUnderwear
            ? "Opens an email to Measured Size with this item's details, the size shown and your browser's name. Nothing is sent until you send it."
            : "Opens an email to Measured Size with this bra's details, the size shown and your browser's name. Nothing is sent until you send it."
    }

    var body: some View {
        List {
            // Phase 541, Dan's pick for mockup 3 (option C, 2026-12-05): the tags she scanned today, at the top of Saved, as
            // the scanner's own "Scanned today" list draws them; it still clears at midnight.
            if !today.tags.isEmpty {
                Section {
                    ForEach(Array(today.tags.enumerated()), id: \.element.id) { index, tag in
                        scannedRow(tag, index: index)
                    }
                } header: {
                    // The list's own header style draws it in capitals; it is spoken and read as written.
                    Text("Scanned today (\(today.tags.count))")
                        .accessibilityLabel("Scanned today (\(today.tags.count))")
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityIdentifier("savedScannedTodayHeading")
                } footer: {
                    WholeWords(AppFlags.swimUnderwear ? "Cleared at midnight. Saved items stay in Saved." : "Cleared at midnight. Saved bras stay in Saved.")
                        .accessibilityIdentifier("savedScannedTodayFoot")
                }
                // The group (savedScannedToday) is found by its rows' and heading's own identifiers: a modifier on a Section
                // is handed to each of its rows (the pre-run review's finding 2).
            }
            if model.entries.isEmpty {
                Section {
                    WholeWords(emptyLine)
                        .foregroundStyle(Theme.ink)
                        .accessibilityElement(children: .ignore)
                        // Phase 520 (F6.8 / F5.3; N3): spoken as shown (it read the flag-off line with the flag on).
                        .accessibilityLabel(emptyLine)
                        .accessibilityIdentifier("savedBrasEmpty")
                } header: {
                    savedHeading
                }
            } else {
                Section {
                    ForEach(Array(model.entries.enumerated()), id: \.element.id) { index, bra in
                        row(bra, index: index)
                    }
                } header: {
                    savedHeading
                } footer: {
                    WholeWords("This is what your card said the day you saved each one. Open one to read it fresh.")
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("This is what your card said the day you saved each one. Open one to read it fresh.")
                        .accessibilityIdentifier("savedBrasUnderList")
                }
            }
            Section {
                WholeWords(whereLine)
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(whereLine)
                    .accessibilityIdentifier("savedBrasWhere")
                if !model.entries.isEmpty {
                    Button(role: .destructive) {
                        clearTapped()
                    } label: {
                        WholeWords(clearWords, alignment: .center)
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .accessibilityLabel(clearWords)
                    .accessibilityIdentifier("savedBrasClear")
                }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Theme.page)
        .accessibilityIdentifier("savedBrasList")
        // Phase 513 (RULEBOOK 497.11): with the swimUnderwear flag on, the tab's title "Saved".
        .navigationTitle(AppFlags.swimUnderwear ? "Saved" : "Saved bras")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            // Phase 541: a list from another day goes first (midnight came while the app was away).
            today.clearIfNewDay()
            model.reload()
        }
        // A tab stays alive when she leaves it: Clear all's first press doesn't wait for her return.
        .onDisappear {
            clearTask?.cancel()
            clearArmed = false
        }
    }

    private var clearWords: String {
        clearArmed ? "Press again to clear all \(model.entries.count)" : "Clear all"
    }

    /// Phase 541 (Dan's mockup 3): "Saved", the heading over her saved items, under the "Scanned today" group (and only
    /// with it: with nothing scanned today, the list is the tab's own, as before).
    @ViewBuilder private var savedHeading: some View {
        if !today.tags.isEmpty {
            Text(SavedWords.heading)
                .accessibilityLabel(SavedWords.heading)
                .accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("savedBrasHeading")
        }
    }

    /// Phase 541 (Dan's mockup 3): one tag scanned today, as the scanner's "Scanned today" list draws it, its heart saving it
    /// to Saved (ScanSaving, the scanner's own heart).
    private func scannedRow(_ tag: ScannedTag, index: Int) -> some View {
        let saved = model.entries.contains { $0.id == tag.id }
        return HStack(alignment: .top, spacing: 10) {
            VStack(alignment: .leading, spacing: 4) {
                (Text(tag.brand).font(.headline).foregroundColor(Theme.ink) + Text(" \(tag.tag)").font(.subheadline).foregroundColor(Theme.soft))
                HStack(spacing: 6) {
                    WholeWords(tag.row).font(.subheadline).foregroundStyle(Theme.ink)
                    if let badge = tag.badge { MySizesBadge(text: badge, tone: tag.tone ?? "uncertain") }
                }
            }
            Spacer()
            if tag.saved != nil {
                Button {
                    ScanSaving.toggle(tag)
                    model.reload()
                } label: {
                    Image(systemName: saved ? "heart.fill" : "heart")
                        .foregroundStyle(Theme.rose)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel(saved ? "Saved" : "Save")
                .accessibilityIdentifier("savedScannedSave-\(index)")
            }
        }
        .listRowBackground(Theme.panel)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("savedScannedRow-\(index)")
    }

    /// The first press only asks; it stands down after 5 seconds, as "Delete my saved data" does.
    private func clearTapped() {
        guard clearArmed else {
            clearArmed = true
            clearTask?.cancel()
            clearTask = Task {
                try? await Task.sleep(for: .seconds(5))
                if !Task.isCancelled { clearArmed = false }
            }
            return
        }
        clearTask?.cancel()
        clearArmed = false
        model.clear()
    }

    private func row(_ bra: SavedBra, index: Int) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if bra.isScanned {
                // Phase 485: a tag scanned in a store has no listing: its row is text, never a link.
                rowContent(bra)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(bra.title)
                    .accessibilityValue(spoken(bra))
                    .accessibilityIdentifier("savedBrasScanned-\(index)")
            } else {
                Button {
                    guard let url = URL(string: bra.address) else { return }
                    open(url)
                } label: {
                    rowContent(bra)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Open \(bra.title) at \(bra.store)")
                .accessibilityValue(spoken(bra))
                .accessibilityAddTraits(.isButton)
                .accessibilityIdentifier("savedBrasOpen-\(index)")
            }
            HStack {
                Spacer()
                Button("Remove") { model.remove(bra) }
                    .buttonStyle(.borderless)
                    .font(.subheadline.weight(.semibold))
                    .tint(Theme.rose)
                    .frame(minHeight: 44)
                    .accessibilityLabel("Remove \(bra.title) from Saved")
                    .accessibilityIdentifier("savedBrasRemove-\(index)")
            }
            boughtIt(bra, index: index)
        }
        .padding(.vertical, 4)
        .listRowBackground(Theme.panel)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("savedBrasRow-\(index)")
    }

    /// Phase 470 (Dan's answers, 2026-11-04): the report flow, filled in with this bra; the phone's mail app sends it.
    @ViewBuilder private func boughtIt(_ bra: SavedBra, index: Int) -> some View {
        Button {
            boughtItMeasurements = false
            boughtItOpen = boughtItOpen == bra.id ? nil : bra.id
        } label: {
            WholeWords("Bought it? Tell us how it fit.")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.rose)
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.borderless)
        .accessibilityLabel("Bought \(bra.title)? Tell us how it fit.")
        .accessibilityIdentifier("savedBrasBoughtIt-\(index)")
        if boughtItOpen == bra.id {
            WholeWords(boughtItLead)
                .font(.footnote)
                .foregroundStyle(Theme.soft)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(boughtItLead)
                .accessibilityIdentifier("savedBrasBoughtItLead-\(index)")
            Toggle("Add my measurements", isOn: $boughtItMeasurements)
                .tint(Theme.rose)
                .accessibilityIdentifier("savedBrasBoughtItMeasurements-\(index)")
            Button {
                let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
                // Phase 520 (N22): her waist and hips too, where saved, for a swim or underwear item.
                let words = boughtItMeasurements ? ShopStorage.shared.measurementsForReport(withWaistHips: bra.kind != nil) : nil
                if let mail = bra.howItFitMail(browser: "the Measured Size app (Saved tab)", measurements: words, version: version) { openURL(mail) }
            } label: {
                WholeWords("Write the email \u{203A}")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.rose)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .accessibilityLabel("Write the email")
            .accessibilityIdentifier("savedBrasBoughtItWrite-\(index)")
        }
    }

    /// Beside the photo at the usual text sizes; under it at the accessibility sizes, so nothing is cut off.
    @ViewBuilder private func rowContent(_ bra: SavedBra) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        layout {
            SavedPhoto(address: bra.photo)
            VStack(alignment: .leading, spacing: 3) {
                WholeWords(bra.title)
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                // Phase 513 (SU-10, RULEBOOK 497.11): with the swimUnderwear flag on, each item names its kind.
                if AppFlags.swimUnderwear {
                    WholeWords(MySizesGarmentWords.kinds[bra.kind ?? "bra"] ?? "")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.rose)
                }
                let place = [bra.store, bra.colour].filter { !$0.isEmpty }.joined(separator: " \u{00B7} ")
                if !place.isEmpty {
                    WholeWords(place)
                        .font(.footnote)
                        .foregroundStyle(Theme.soft)
                }
                sizeLine(bra)
                if !bra.badge.isEmpty {
                    MySizesBadge(text: bra.badge, tone: bra.tone)
                        .padding(.vertical, 1)
                }
                if !bra.herNote.isEmpty {
                    WholeWords(bra.herNote)
                        .font(.footnote)
                        .foregroundStyle(Theme.soft)
                }
                if !bra.reason.isEmpty {
                    WholeWords(bra.reason)
                        .font(.footnote)
                        .foregroundStyle(Theme.soft)
                }
                WholeWords(bra.dateLine())
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                if let older = bra.olderLine(measuredAt: model.measuredAt) {
                    WholeWords(older)
                        .font(.footnote)
                        .foregroundStyle(Theme.soft)
                }
            }
        }
    }

    private func sizeLine(_ bra: SavedBra) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            if !bra.caption.isEmpty {
                WholeWords("\(bra.caption):")
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
            }
            Text(bra.size)
                .font(.title3.weight(.bold))
                .foregroundStyle(Theme.ink)
                .strikethrough(bra.struck)
                .fixedSize(horizontal: false, vertical: true)
            if !bra.yours.isEmpty {
                WholeWords("(your \(bra.yours))")
                    .font(.footnote)
                    .foregroundStyle(Theme.soft)
            }
        }
    }

    /// What VoiceOver reads after the entry's name, in the order it shows.
    private func spoken(_ bra: SavedBra) -> String {
        var parts: [String] = []
        if AppFlags.swimUnderwear, let kind = MySizesGarmentWords.kinds[bra.kind ?? "bra"] { parts.append(kind) }
        if bra.isScanned { parts.append(bra.store) }
        if !bra.colour.isEmpty { parts.append(bra.colour) }
        parts.append([bra.caption, bra.size].filter { !$0.isEmpty }.joined(separator: ", "))
        if !bra.yours.isEmpty { parts.append("your \(bra.yours)") }
        for text in [bra.badge, bra.herNote, bra.reason] where !text.isEmpty { parts.append(text) }
        parts.append(bra.dateLine())
        if let older = bra.olderLine(measuredAt: model.measuredAt) { parts.append(older) }
        return parts.map { $0.trimmingCharacters(in: CharacterSet(charactersIn: ".")) }.joined(separator: ". ")
    }
}
