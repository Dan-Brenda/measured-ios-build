// Phase 460 (Dan's brief, app features, item 1, 2026-10-22): "What I wear now".
// After her measurements in the welcome (optional; "Skip" moves on), and from
// Home or My sizes any time: the bra size she buys today, a US band and cup
// picked from the engine's ladders, or neither (Phase 520: shown as "Band" and "Cup"; pickers only, no typing:
// the addendum of 2026-10-24, items 1 and 4). Home then shows one honest line
// beside her size in place of the general
// one (src/measuredNotes.js wearNowLine(), the card's words, through
// MySizesEngine). It never changes a size: her measurements stay the base
// (principle 3), and nothing the sizing reads looks at it. Kept beside her
// measurements on the phone (ShopStorage, `measuredWearNow`), changed or removed
// here, and deleted by "Delete my saved data".

import SwiftUI

/// The choices, the engine's own ladders (src/measuredNotes.js wearNowChoices(); ios/mySizes.test.js keeps them equal).
enum WearNow {
    static let bands = [28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54]
    static let cups = ["AA", "A", "B", "C", "D", "DD", "DDD", "G", "H", "I", "J", "K", "L", "M", "N", "O"]
    /// The addendum, item 1: the two letters the engine prints with their other reading.
    static let paired = ["DD": "DD/E", "DDD": "DDD/F"]
    /// Phase 520 (known item 1; RULEBOOK words N25, the coordinator, 2026-11-21): the empty choice is the picker's own
    /// name, "Band" and "Cup"; "Band: I'm not sure" and "Cup: I'm not sure" were cut off.
    static let noBand = "Band"
    static let noCup = "Cup"
    static let title = "The size you wear now"
    /// Phase 520 (RULEBOOK words E25): no line explaining what it changes.
    static let hint = "Optional: the bra size you buy today, in US sizes."
    /// Home's and My sizes' small text button to it (the addendum, item 4: "Add the size you wear now", then "Edit").
    static func button(set: Bool) -> String { set ? "Edit" : "Add the size you wear now" }
    static func buttonLabel(set: Bool) -> String { set ? "Edit the size you wear now" : "Add the size you wear now" }
}

struct WearNowFormView: View {
    enum Mode { case sheet, welcome }

    @ObservedObject var model: MySizesModel
    var mode: Mode = .sheet
    /// The welcome's own end, after Save or "Skip".
    var finished: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    /// 0 and "" are none chosen ("Band", "Cup").
    @State private var band = 0
    @State private var cup = ""

    private var chosen: Bool { band != 0 && !cup.isEmpty }

    var body: some View {
        switch mode {
        case .welcome:
            form
        case .sheet:
            NavigationStack {
                form
                    .navigationTitle(WearNow.title)
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Cancel") { dismiss() }
                        }
                    }
            }
        }
    }

    private var form: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if mode == .welcome {
                    Text(WearNow.title)
                        .font(Theme.heading(28))
                        .foregroundStyle(Theme.plum)
                        .accessibilityAddTraits(.isHeader)
                        .padding(.top, 24)
                }
                Text(WearNow.hint)
                    .foregroundStyle(Theme.soft)
                    .fixedSize(horizontal: false, vertical: true)
                VStack(alignment: .leading, spacing: 12) {
                    picker("Band", id: "wearNowBand", selection: $band) {
                        Text(WearNow.noBand).tag(0)
                        ForEach(WearNow.bands, id: \.self) { Text(String($0)).tag($0) }
                    }
                    Divider()
                    picker("Cup", id: "wearNowCup", selection: $cup) {
                        Text(WearNow.noCup).tag("")
                        ForEach(WearNow.cups, id: \.self) { Text(WearNow.paired[$0] ?? $0).tag($0) }
                    }
                }
                .padding(14)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.panel))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
                Button {
                    model.setWearNow(band: band, cup: cup)
                    close()
                } label: {
                    Text("Save")
                        .font(.headline)
                        .foregroundStyle(Theme.cream)
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(chosen ? Theme.iconRose : Theme.muted))
                }
                .buttonStyle(.plain)
                .disabled(!chosen)
                .accessibilityIdentifier("wearNowSave")
                // The addendum, item 4: "Skip" in setup, which never blocks finishing it; "Remove" where one is saved.
                if mode == .welcome {
                    Button("Skip") { close() }
                        .font(.subheadline.weight(.semibold))
                        .tint(Theme.rose)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .accessibilityHint("Finishes setup. You can add it later on Home.")
                        .accessibilityIdentifier("wearNowSkip")
                } else if model.wearNow != nil {
                    Button("Remove", role: .destructive) {
                        model.clearWearNow()
                        close()
                    }
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .accessibilityIdentifier("wearNowClear")
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(mode == .welcome ? AnyView(Theme.welcomeWash.ignoresSafeArea()) : AnyView(Theme.page.ignoresSafeArea()))
        .accessibilityIdentifier(mode == .welcome ? "welcomeWearNow" : "wearNowForm")
        .onAppear {
            if let parts = model.wearNowParts {
                band = parts.band
                cup = parts.cup
            }
        }
    }

    /// One choice: its name, and a menu of the ladder with none chosen ("Band", "Cup") first.
    private func picker<Value: Hashable, Options: View>(_ title: String, id: String, selection: Binding<Value>,
                                                      @ViewBuilder options: () -> Options) -> some View {
        HStack(alignment: .firstTextBaseline) {
            // Phase 470 (the October 26 controls sweep, Dan's answer): hidden from VoiceOver, so the picker
            // beside it reads its name once, with its value.
            Text(title)
                .font(.headline)
                .foregroundStyle(Theme.ink)
                .accessibilityHidden(true)
            Spacer(minLength: 8)
            // Phase 471 (run 107: each picker read "Band, Band" and "Cup, Cup"): its own title is its name, so no
            // second label is added to it.
            Picker(title, selection: selection, content: options)
                .pickerStyle(.menu)
                .tint(Theme.rose)
                .accessibilityIdentifier(id)
        }
    }

    private func close() {
        if mode == .welcome {
            finished?()
        } else {
            dismiss()
        }
    }
}
