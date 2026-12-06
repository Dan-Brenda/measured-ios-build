// Phase 398: what Measured Size is, and where to read more. Every link opens
// in Safari or Mail; the app itself fetches nothing. Phase 400: one line for
// the Shop tab, and what its browser keeps (nothing). Phase 406: "How to use",
// the step-by-step guide on measuredsize.com for this iPhone or iPad. Phase 410:
// the opening paragraph names My sizes. Phase 412: the Shop tab leads, and the
// Safari extension's step-by-step guide lives here, "Use Measured Size in
// Safari", no longer a tab of its own. Phase 452: developer mode, for Dan: the
// version number tapped seven times turns it on (and seven more, off); with it
// on, a Developer section opens the pages saved for testing
// (SavedCapturesView.swift, ios/Shared/DeveloperCaptures.swift). A shopper never
// meets it: nothing says the version can be tapped. Phase 476: "Rate Measured Size on the App Store", a row of its
// own before the version, which opens the App Store's page for writing a rating or review; only her tap opens it.

import SwiftUI
import UIKit

enum Links {
    static let site = URL(string: "https://measuredsize.com/")!
    static let howItWorks = URL(string: "https://measuredsize.com/how-it-works.html")!
    static let privacy = URL(string: "https://measuredsize.com/privacy.html")!
    static let terms = URL(string: "https://measuredsize.com/terms.html")!
    static let support = URL(string: "mailto:support@measuredsize.com")!
    /// Phase 406: the help section's guide for the device she holds.
    static let helpIPhone = URL(string: "https://measuredsize.com/help/iphone.html")!
    static let helpIPad = URL(string: "https://measuredsize.com/help/ipad.html")!
    /// Phase 476: the App Store's page for rating or reviewing the app (its id, id6821079398).
    static let rate = URL(string: "https://apps.apple.com/app/id6821079398?action=write-review")!
}

struct AboutView: View {
    /// Phase 412: the Safari setup guide, pushed on About's own stack (RootView).
    var openGuide: () -> Void = {}
    /// Phase 452: developer mode, and the taps on the version that switch it.
    @State private var developer = DeveloperMode.isOn
    @State private var versionTaps = 0
    @State private var lastVersionTap = Date.distantPast
    @State private var showCaptures = false
    /// Phase 460: the re-measure reminder, off unless she turns it on.
    @ObservedObject private var reminder = MeasureReminder.shared
    @ObservedObject private var places = ShopPlaces.shared
    /// While iOS asks her about notifications, the switch shows what she chose.
    @State private var turningOn = false
    @Environment(\.openURL) private var openURL
    #if DEBUG
    /// Phase 476: the address a link opened, in a UI test's launch with the stand-in (-ratingStandIn) only.
    @State private var openedForTest = ""
    #endif

    private var version: String {
        let info = Bundle.main.infoDictionary ?? [:]
        let short = info["CFBundleShortVersionString"] as? String ?? ""
        let build = info["CFBundleVersion"] as? String ?? ""
        return build.isEmpty ? short : "\(short) (\(build))"
    }

    var body: some View {
        List {
            Section {
                HStack(spacing: 12) {
                    BrandMark(size: 44)
                    VStack(alignment: .leading, spacing: 2) {
                        WholeWords("Measured Size")
                            .font(Theme.heading(22))
                            .foregroundStyle(Theme.rose)
                        // Phase 520 (RULEBOOK words N6): with the swimUnderwear flag on, the site's approved heading (515.8).
                        WholeWords(AppFlags.swimUnderwear ? "Your Measured Size in bras, swim and underwear, in each store's own labels." : "Your bra size in each store's own labels.")
                            .font(.subheadline)
                            .foregroundStyle(Theme.soft)
                    }
                }
                .padding(.vertical, 4)
                WholeWords("Shop inside this app, in the Shop tab: open a store, then a \(AppFlags.swimUnderwear ? "bra, swimsuit or underwear" : "bra"), and Measured Size shows your size in that listing's own labels, whether it's in stock, and how sure it is. My sizes shows your size at each brand, even with no signal. You can also use Measured Size in Safari.")
                    .foregroundStyle(Theme.soft)
            }
            // Phase 502 (RULEBOOK 497.1, 501.3): the only place the counts appear, read from stores.json and the calculator's brands.
            Section(ShopDirectory.whereItWorks) {
                WholeWords(ShopDirectory.aboutLine)
                    .foregroundStyle(Theme.soft)
                    .accessibilityIdentifier("aboutWhereItWorks")
            }
            Section {
                Button { openGuide() } label: {
                    HStack {
                        row("Use Measured Size in Safari", "safari")
                            .foregroundStyle(Theme.ink)
                        Spacer()
                        Image(systemName: "chevron.forward")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.muted)
                            .accessibilityHidden(true)
                    }
                }
                .accessibilityHint("The steps to switch on the Safari extension.")
                .accessibilityIdentifier("aboutSafariGuide")
            } footer: {
                WholeWords("Optional. Safari needs it switched on once, in a few steps.")
            }
            reminderSection
            Section("Private by design") {
                row("Your measurements stay on this \(Device.name).", Device.isPad ? "ipad" : "iphone")
                row("No account, no tracking, no ads.", "hand.raised")
                row("Nothing is sent to Measured Size.", "lock")
                row("The Shop tab keeps no sign-ins, cookies or browsing history.", "bag")
            }
            .foregroundStyle(Theme.ink)
            Section("Read more") {
                Link(destination: Device.isPad ? Links.helpIPad : Links.helpIPhone) { row("How to use", "questionmark.circle") }
                Link(destination: Links.howItWorks) { row("How it works", "book") }
                Link(destination: Links.privacy) { row("Privacy policy", "hand.raised.square") }
                Link(destination: Links.terms) { row("Terms of use", "doc.text") }
                Link(destination: Links.site) { row("measuredsize.com", "safari") }
            }
            Section {
                Link(destination: Links.support) { row("support@measuredsize.com", "envelope") }
            } header: {
                Text("Found a wrong size?")
            } footer: {
                WholeWords("Write to us with the listing's address and the size you were shown.")
            }
            Section {
                Link(destination: Links.rate) { row("Rate Measured Size on the App Store", "star") }
                    .accessibilityHint("Opens the App Store, where you can rate or review Measured Size.")
                    .accessibilityIdentifier("aboutRate")
            }
            if developer {
                Section {
                    Button { showCaptures = true } label: {
                        Label("Saved for testing", systemImage: "tray.full")
                            .foregroundStyle(Theme.ink)
                    }
                    .accessibilityIdentifier("aboutSavedForTesting")
                    Button {
                        DeveloperMode.set(false)
                        developer = DeveloperMode.isOn
                    } label: {
                        Label("Turn off developer mode", systemImage: "hammer")
                            .foregroundStyle(Theme.ink)
                    }
                    .accessibilityIdentifier("aboutDeveloperOff")
                } header: {
                    Text("Developer")
                } footer: {
                    Text("Save page for testing is in the Shop tab's … menu and in the card's developer tools, in the Shop tab and in Safari. The card also saves a page by itself when one of its self-checks finds it read the page wrong.")
                }
            }
            Section {
                LabeledContent("Version", value: version)
                    .contentShape(Rectangle())
                    // Phase 520 (the 1.1.0 audit, F6.13): the seven taps that switch developer mode, Debug builds only.
                    #if DEBUG
                    .onTapGesture { versionTapped() }
                    #endif
                    .accessibilityIdentifier("aboutVersion")
            }
        }
        .sheet(isPresented: $showCaptures) { SavedCapturesView() }
        #if DEBUG
        // Phase 476: a UI test's launch with the stand-in sees which address a link would open, and stays in the app.
        .environment(\.openURL, OpenURLAction { url in
            guard AppTestLaunch.ratingStandIn else { return .systemAction }
            openedForTest = url.absoluteString
            return .handled
        })
        .overlay(alignment: .topLeading) {
            if AppTestLaunch.ratingStandIn {
                Text("opened")
                    .font(.system(size: 2))
                    .foregroundStyle(.clear)
                    .frame(width: 4, height: 4)
                    .accessibilityElement()
                    .accessibilityLabel("opened:\(openedForTest)")
                    .accessibilityIdentifier("aboutOpenedProbe")
            }
        }
        #endif
        .scrollContentBackground(.hidden)
        .background(Theme.page)
        .navigationTitle("About")
    }

    /// Phase 464 (Dan's brief, item 2): a row's icon and words, the words wrapping only between words
    /// (an address too wide for the row is drawn smaller, never broken or cut off).
    private func row(_ text: String, _ symbol: String) -> some View {
        Label {
            WholeWords(text)
        } icon: {
            Image(systemName: symbol)
                .accessibilityHidden(true)
        }
    }

    /// Phase 460 (Dan's brief, item 3; the addendum, items 7, 10 and 12): the one place for the reminder to
    /// re-measure, under "Reminders". Off unless she turns it on; once, 3, 6 or 12 months after she last
    /// updates her measurements; iOS asks about notifications only when she turns it on (MeasureReminder.swift).
    private var reminderSection: some View {
        Section {
            // Phase 465 (the 1.0.6 release build's run 102): the words beside the switch, the switch on its own. As the
            // Toggle's own label, WholeWords' word-by-word layout made the switch's spoken label the phrase four times
            // (once per word) and put its name on a composite element, not on the switch; so the words are drawn
            // here, hidden from VoiceOver, and the switch carries the plain label.
            HStack(alignment: .center, spacing: 12) {
                WholeWords("Remind me to re-measure")
                    .foregroundStyle(Theme.ink)
                    .accessibilityHidden(true)
                Spacer(minLength: 0)
                Toggle("Remind me to re-measure", isOn: Binding(
                    get: { places.reminderMonths != nil || turningOn },
                    set: { on in
                        if on {
                            turningOn = true
                            Task {
                                await reminder.turnOn(months: places.reminderMonths ?? MeasureReminder.standard)
                                turningOn = false
                            }
                        } else {
                            reminder.turnOff()
                        }
                    }))
                    .labelsHidden()
                    .tint(Theme.rose)
                    .accessibilityIdentifier("aboutReminder")
            }
            if places.reminderMonths != nil {
                Picker("Remind me after", selection: Binding(
                    get: { places.reminderMonths ?? MeasureReminder.standard },
                    set: { months in Task { await reminder.turnOn(months: months) } })) {
                    ForEach(MeasureReminder.choices, id: \.self) { months in
                        Text("\(months) months").tag(months)
                    }
                }
                .foregroundStyle(Theme.ink)
                .accessibilityIdentifier("aboutReminderMonths")
            }
            // The addendum, item 10: declined, the switch is back off, with one line and the way to Settings.
            if reminder.refused {
                WholeWords("Notifications are off for Measured Size in Settings.")
                    .foregroundStyle(Theme.ink)
                    .accessibilityIdentifier("aboutReminderRefused")
                Button("Open Settings") {
                    if let settings = URL(string: UIApplication.openSettingsURLString) { openURL(settings) }
                }
                .accessibilityHint("Opens Measured Size's page in Settings, where notifications can be turned on.")
                .accessibilityIdentifier("aboutReminderSettings")
            }
            #if DEBUG
            // The UI tests read what is scheduled; a test launch only.
            if AppTestLaunch.keepsNothing {
                Text("Scheduled: \(reminder.scheduled ?? "none")")
                    .font(.caption2)
                    .foregroundStyle(Theme.muted)
                    .accessibilityIdentifier("aboutReminderScheduled")
            }
            #endif
        } header: {
            Text("Reminders")
        } footer: {
            WholeWords(places.reminderMonths != nil
                 ? "One reminder at 10 am, that long after your last update."
                 : "Off unless you turn it on.")
                .accessibilityIdentifier("aboutReminderFooter")
        }
    }

    /// Phase 452: seven taps on the version, each within two seconds of the last, switch developer mode.
    private func versionTapped() {
        let now = Date()
        versionTaps = now.timeIntervalSince(lastVersionTap) < 2 ? versionTaps + 1 : 1
        lastVersionTap = now
        guard versionTaps >= DeveloperMode.taps else { return }
        versionTaps = 0
        DeveloperMode.set(!DeveloperMode.isOn)
        developer = DeveloperMode.isOn
    }
}
