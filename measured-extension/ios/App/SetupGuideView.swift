// Phase 398: from install to the extension switched on in Safari and allowed
// on shopping sites, in iOS's own words.
//
// Phase 406 (Dan's decision, 2026-10-08: a guide a first-timer can follow
// without help): one action per step, each with a real picture of the screen
// she will see, what to tap outlined in rose, iPhone pictures on an iPhone and
// iPad pictures on an iPad (the pictures are in the app's Guide/ folder,
// ios/guide/, made by audits/help-pictures.py from the iOS simulator; the same
// ones are on measuredsize.com/help/). On iOS 26.2 and later the app opens
// Safari's extension settings itself ("Safari settings", as the Shop tab's
// banner does since Phase 400); on iOS 18 to 26.1 the steps go through
// Settings, Apps, Safari, Extensions. Then the two stores to allow, Safari on a
// listing, and a walkthrough of the Shop tab.
//
// Phase 412: the Shop tab is the main way now and needs no setup, so this
// guide is optional, opened from About ("Use Measured Size in Safari") or the
// Shop home's card, never a step she must finish. Its Shop part says "Find my
// size" for the size bar; its pictures are retaken in the help pictures
// refresh phase (PHASE412_APP_SHOP_FIRST_FINDINGS.md lists them).
//
// Phase 421 (the help pictures refresh): every picture retaken from the
// finished app and card (capture run 38174351500): Safari's question on Old
// Navy, a gap.com store, on the iPhone; the iPad's form and card on the
// listing; the Shop tab as it is since Phase 415. New steps: "Show me on the
// page" in Safari's card and the Shop tab's card, and "Stores" to go back.

import SafariServices
import SwiftUI
import UIKit

struct GuideStep: Identifiable {
    let id: String
    /// The one action, said first ("Tap Allow.").
    let action: String
    /// A short plain sentence after it, when one helps.
    var note: String? = nil
    /// The picture, a file in Guide/ named for the device ("iphone-gap.webp").
    var picture: String? = nil
    /// What the picture shows, for VoiceOver.
    var alt: String = ""
    /// A button in place of a picture, when the step's tap is in this app.
    var button: (label: String, run: () -> Void)? = nil
}

struct GuideSection: Identifiable {
    let id: String
    let title: String
    var intro: String? = nil
    let steps: [GuideStep]
}

struct SetupGuideView: View {
    /// Phase 415: My sizes (the calculator, folded into it, before).
    var openMySizes: () -> Void = {}
    var openShop: () -> Void = {}

    // Phase 401: on iPad, Safari lists Measured Size under its extensions
    // button at the right end of the address bar, not in the page menu
    // (recorded on an iPad Pro 13-inch simulator, iPadOS 26.5).
    private var pad: Bool { Device.isPad }

    /// iOS 26.2 and later let the app open Safari's extension settings.
    private var opensSafariSettings: Bool {
        #if DEBUG
        // The UI tests show the older steps on a newer simulator with this.
        if ProcessInfo.processInfo.arguments.contains("-guideSettingsPath") { return false }
        #endif
        if #available(iOS 26.2, *) { return true }
        return false
    }

    private func openSafariSettings() {
        if #available(iOS 26.2, *) {
            SFSafariSettings.openExtensionsSettings(forIdentifiers: [ShopFlags.extensionID]) { _ in }
        }
    }

    /// Phase 406's fresh-eyes check: Safari's warning under the switch is the likeliest place to stop.
    static let allowNote = "The switch turns green. Under it, Safari lists what any extension could see, passwords and credit cards included. Measured Size reads only the bra listing you open it on, and sends nothing anywhere."

    private var allowExtension: GuideStep {
        GuideStep(id: "allow-extension", action: "Turn on \u{201C}Allow Extension\u{201D}.", note: Self.allowNote,
                  picture: "allow-extension", alt: "Measured Size's settings in Safari. The Allow Extension switch, still off, is outlined.")
    }

    private var switchOn: GuideSection {
        if opensSafariSettings {
            return GuideSection(id: "switch-on", title: "Switch it on in Safari", steps: [
                // Phase 410 (Dan's decision 1 at the Phase 406 merge): step 1 no longer
                // promises where Settings lands (the simulator stops at Settings' own
                // list), in the site's words (release/help.js); step 2 keeps the way on.
                GuideStep(id: "safari-settings", action: "Tap \u{201C}Safari settings\u{201D}.",
                          note: "The Settings app opens. If it doesn't show \u{201C}Measured Size\u{201D} after a few seconds, tap \u{201C}Apps\u{201D}, then \u{201C}Safari\u{201D}, then \u{201C}Extensions\u{201D}.",
                          button: (label: "Safari settings", run: openSafariSettings)),
                GuideStep(id: "opened", action: "Tap \u{201C}Measured Size\u{201D}.",
                          note: "It is in Safari's list of extensions. If you don't see that list, tap Apps, then Safari, then Extensions.",
                          picture: "extensions", alt: "Safari's Extensions settings, listing Measured Size as Off. Its row is outlined."),
                allowExtension,
            ])
        }
        return GuideSection(id: "switch-on", title: "Switch it on in Safari", steps: [
            GuideStep(id: "settings", action: "Open the Settings app.", note: "Its icon is a gray gear on your Home Screen.",
                      picture: "settings", alt: "The Settings app, open at the top of its list."),
            GuideStep(id: "settings-apps", action: pad ? "Tap \u{201C}Apps\u{201D}, in the list on the left." : "Scroll down and tap \u{201C}Apps\u{201D}.",
                      note: pad ? "Scroll that list if you don't see it." : "It is near the bottom of the list.",
                      picture: "settings-apps", alt: "The Settings app. The Apps row is outlined."),
            GuideStep(id: "apps-safari", action: "Scroll down and tap \u{201C}Safari\u{201D}.", note: "The apps are in A to Z order.",
                      picture: "apps-safari", alt: "The list of apps in Settings, at S. The Safari row is outlined."),
            GuideStep(id: "safari-extensions", action: "Scroll down and tap \u{201C}Extensions\u{201D}.",
                      picture: "safari-extensions", alt: "Safari's settings, part way down. The Extensions row is outlined."),
            GuideStep(id: "extensions", action: "Tap \u{201C}Measured Size\u{201D}.",
                      picture: "extensions", alt: "Safari's Extensions settings, listing Measured Size as Off. Its row is outlined."),
            allowExtension,
        ])
    }

    private var twoStores: GuideSection {
        GuideSection(id: "two-stores", title: "Allow it on two stores",
                     intro: "Two stores, gap.com and target.com, load their sizes as the page opens, so Measured Size needs to be allowed there first. Every other store only needs your tap.",
                     steps: [
            GuideStep(id: "gap", action: "On the same screen, scroll down and tap \u{201C}gap.com\u{201D}.",
                      picture: "gap", alt: "The lower part of Measured Size's settings. The gap.com row, set to Ask, is outlined."),
            GuideStep(id: "gap-allow", action: "Tap \u{201C}Allow\u{201D}.",
                      picture: "gap-allow", alt: "The choices for gap.com: Ask, Deny and Allow. Allow is outlined."),
            GuideStep(id: "back", action: pad ? "Tap the back arrow at the top of the right-hand side." : "Tap the back arrow at the top left.",
                      picture: "back", alt: "gap.com set to Allow, with a check mark. The back arrow is outlined."),
            GuideStep(id: "target", action: "Tap \u{201C}target.com\u{201D}.",
                      picture: "target", alt: "Measured Size's settings again, gap.com now Allow. The target.com row is outlined."),
            GuideStep(id: "target-allow", action: "Tap \u{201C}Allow\u{201D}.",
                      picture: "target-allow", alt: "The choices for target.com: Ask, Deny and Allow. Allow is outlined."),
        ])
    }

    private var inSafari: GuideSection {
        GuideSection(id: "in-safari", title: "See your size in Safari", steps: [
            GuideStep(id: "listing", action: "Go to your Home Screen, open Safari, and go to a bra's own page in a store.",
                      note: "A page for one bra, with its sizes, not a page of search results.",
                      picture: "listing", alt: "A bra's page at Target in Safari."),
            pad
                ? GuideStep(id: "menu-button", action: "Tap the Manage Extensions button, the puzzle piece at the right end of the address bar.",
                            note: "If you see a pink M there too, you can tap that instead. " + Self.padNarrowWindow,
                            picture: "menu-button", alt: "The top of Safari. The Manage Extensions button, a puzzle piece, is outlined.")
                : GuideStep(id: "menu-button", action: "Tap the Page Menu button: the small page icon at the left end of the address bar.",
                            picture: "menu-button", alt: "The bottom of Safari. The Page Menu button is outlined."),
            GuideStep(id: "menu", action: "Tap \u{201C}Measured Size\u{201D}.",
                      note: "If you see an orange triangle beside it, Safari will ask you first. That's the next step.",
                      picture: "menu", alt: "Safari's menu. The Measured Size row is outlined."),
            GuideStep(id: "asked", action: "If Safari asks about the website, tap \u{201C}Always Allow\u{2026}\u{201D}.",
                      note: pad
                        ? "Safari asks only on gap.com and target.com, and only if you didn't allow them above. Here it asks about target.com."
                        : "Safari asks only on gap.com and target.com, and only if you didn't allow them above. Here it asks on Old Navy, part of gap.com.",
                      picture: "asked", alt: pad
                        ? "Safari asks whether Measured Size may access target.com. Always Allow is outlined."
                        : "Safari asks whether Measured Size may access oldnavy.gap.com. Always Allow is outlined."),
            GuideStep(id: "asked-again", action: "Then tap \u{201C}Always Allow on This Website\u{201D}.",
                      picture: "asked-again", alt: "Safari asks again, to be sure. Always Allow on This Website is outlined."),
            GuideStep(id: "form", action: "Type your underbust and your bust in their boxes.",
                      note: "Only the first time, and not at all if you saved them in this app: Safari uses the same ones and shows your size. \u{201C}How do I measure?\u{201D}, above the boxes, shows where to measure. If you measured in centimeters, tap \u{201C}cm\u{201D} at the top first. When you're done, put the keyboard away (the check mark or Done above it) to see the Save button.",
                      picture: "form", alt: "Measured Size in Safari asking for underbust and bust. The two boxes are outlined."),
            GuideStep(id: "typed", action: "Tap \u{201C}Save measurements\u{201D}.",
                      note: pad
                        ? "It says \u{201C}Measurements saved\u{201D} for a moment, then shows your size."
                        : "Not the blue check mark at the top: that closes the box. It says \u{201C}Measurements saved\u{201D} for a moment, then shows your size.",
                      picture: "typed", alt: "The same form, with 32 and 38 typed in. Save measurements is outlined."),
            GuideStep(id: "card", action: "Read your size.",
                      note: pad
                        ? "The big size is the one to choose on this listing, in the store's own labels. Tap the page beside the card to close it."
                        : "The big size is the one to choose on this listing, in the store's own labels. Tap the blue check mark at the top right to close it.",
                      picture: "card", alt: "The Measured Size card over the bra's page: recommended size 32DDD, Best Match, in stock, and Show me on the page."),
            GuideStep(id: "show-me", action: "Tap \u{201C}Show me on the page\u{201D} to find your size on the store's page.",
                      note: "The card closes, and Measured Size outlines your size on the page for a few seconds. It never picks a size for you.",
                      picture: "show-me", alt: "The card. Show me on the page is outlined."),
        ])
    }

    private var shopping: GuideSection {
        GuideSection(id: "shopping", title: "Shopping inside the app",
                     intro: "The Shop tab needs no setup: it is a simple web browser with Measured Size built in.",
                     steps: [
            GuideStep(id: "shop-tab", action: "Tap \u{201C}Shop\u{201D}.", note: pad ? "It is at the top of this app." : "It is at the bottom of this app.",
                      picture: "shop-tab", alt: "The app's tabs. Shop is outlined.",
                      button: (label: "Open the Shop tab", run: openShop)),
            GuideStep(id: "shop-stores", action: "Tap a store, like Amazon, or search for one at the bottom.",
                      picture: "shop-stores", alt: "The Shop tab, with the Big stores tile and Find your store at the bottom outlined."),
            GuideStep(id: "shop-banner", action: "If it says \u{201C}This store works best in Safari with Measured Size.\u{201D}, tap \u{201C}Open in Safari\u{201D}.",
                      note: "It says this only on a few stores. The same page opens in Safari. On other stores, carry on below.",
                      picture: "shop-banner", alt: "The note This store works best in Safari with Measured Size, at the top of the Shop tab. Open in Safari is outlined."),
            GuideStep(id: "shop-page", action: "Find a bra and open its page.",
                      note: "Store pages in the Shop tab can look smaller than in Safari.",
                      picture: "shop-page", alt: "A bra's page at Amazon in the Shop tab, with the rose bar at the bottom saying Find my size."),
            GuideStep(id: "shop-your-size", action: "Look at the rose bar at the bottom.",
                      note: "It shows your size as the bra's page opens. If it says \u{201C}Find my size\u{201D}, tap it. Without your measurements, it asks for them first.",
                      picture: "shop-your-size", alt: "The rose bar at the bottom of the page: recommended size 32DDD, Best Match, in stock. It is outlined."),
            GuideStep(id: "shop-card", action: "Tap the bar for the full card.", note: "Tap \u{201C}Done\u{201D} to go back to the page.",
                      picture: "shop-card", alt: "The Measured Size card in the Shop tab: recommended size 32DDD, Best Match. Done is outlined."),
            GuideStep(id: "shop-show-me", action: "Tap \u{201C}Show me on the page\u{201D} to find your size on the store's page.",
                      note: "It shows when your size is a button on the store's page. Measured Size outlines it for a few seconds. It never picks a size for you.",
                      picture: "shop-show-me", alt: "The card on a Macy's bra, recommended size 36E. Show me on the page is outlined."),
            GuideStep(id: "shop-stores-button", action: "To go back to the stores, tap \u{201C}Stores\u{201D} at the top left.",
                      picture: "shop-stores-button", alt: "The top of the Shop tab inside a store. Stores is outlined."),
            pad
                ? GuideStep(id: "shop-open-in-safari", action: "To buy, tap \u{201C}Open in Safari\u{201D} at the top right.",
                            note: "The page opens in Safari, or in the store's own app if you have it. The Shop tab keeps no sign-ins or cart, so buy there.",
                            picture: "shop-open-in-safari", alt: "The Shop tab's top bar. Open in Safari, at the top right, is outlined.")
                : GuideStep(id: "shop-open-in-safari", action: "To buy, tap the compass button at the bottom right.",
                            note: "The page opens in Safari, or in the store's own app if you have it. The Shop tab keeps no sign-ins or cart, so buy there.",
                            picture: "shop-open-in-safari", alt: "The Shop tab's bottom bar, under the rose bar. The compass button, which opens the page in Safari, is outlined."),
        ])
    }

    private var sections: [GuideSection] { [switchOn, twoStores, inSafari, shopping] }

    // A narrow window (Split View, Slide Over) gets Safari's iPhone layout,
    // where Measured Size is in the Page Menu (the iPad probe, Phase 401).
    static let padNarrowWindow = "In a narrow window, Measured Size is in the Page Menu instead, at the left end of the address bar."

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                HStack(spacing: 12) {
                    BrandMark(size: 40)
                    Text("Measured Size")
                        .font(Theme.heading(26))
                        .foregroundStyle(Theme.rose)
                }
                Text("Set up the Safari extension")
                    .font(Theme.heading(30))
                    .foregroundStyle(Theme.ink)
                Text("Measured Size works inside Safari. Switch it on once, and it's there on every bra listing you open. Each step has a picture of what you'll see.")
                    .foregroundStyle(Theme.soft)
                ForEach(sections) { section in
                    GuideSectionView(section: section, pad: pad)
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("No listing to hand?")
                        .font(Theme.heading(20))
                        .foregroundStyle(Theme.ink)
                    Text("My sizes shows your size, your sister sizes and your size in each brand's labels, with no connection.")
                        .foregroundStyle(Theme.soft)
                    Button(action: openMySizes) {
                        Text("Open My sizes")
                            .fontWeight(.semibold)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Theme.rose)
                }
                .padding(.top, 4)
            }
            .padding(16)
            .frame(maxWidth: 640, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.page)
        .navigationTitle("Use in Safari")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct GuideSectionView: View {
    let section: GuideSection
    let pad: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(section.title)
                .font(Theme.heading(22))
                .foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
                .padding(.top, 8)
            if let intro = section.intro {
                Text(intro)
                    .foregroundStyle(Theme.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            ForEach(Array(section.steps.enumerated()), id: \.element.id) { index, step in
                StepCard(number: index + 1, step: step, pad: pad)
            }
        }
    }
}

struct StepCard: View {
    let number: Int
    let step: GuideStep
    let pad: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("\(number)")
                    .font(.headline)
                    .foregroundStyle(Theme.cream)
                    .frame(width: 28, height: 28)
                    .background(Circle().fill(Theme.iconRose))
                    .accessibilityHidden(true)
                Text(step.action)
                    .font(.title3.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel("Step \(number): \(step.action)")
            }
            if let note = step.note {
                Text(note)
                    .foregroundStyle(Theme.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let picture = step.picture {
                GuidePicture(name: picture, alt: step.alt, pad: pad)
            }
            if let button = step.button {
                Button(action: button.run) {
                    Text(button.label)
                        .fontWeight(.semibold)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                }
                .buttonStyle(.borderedProminent)
                .tint(Theme.iconRose)
                .accessibilityIdentifier("guideButton-\(step.id)")
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.panel))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.line))
    }
}

/// One of the guide's pictures, from the app's Guide/ folder: the iPhone's or
/// the iPad's. A real screenshot, so it is shown as it is, on white, in both
/// light and dark mode.
struct GuidePicture: View {
    let name: String
    let alt: String
    let pad: Bool

    private var image: UIImage? {
        let file = "\(pad ? "ipad" : "iphone")-\(name)"
        guard let path = Bundle.main.path(forResource: file, ofType: "webp", inDirectory: "Guide") else { return nil }
        return UIImage(contentsOfFile: path)
    }

    var body: some View {
        if let image {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .frame(maxWidth: pad ? 520 : 320)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line))
                .frame(maxWidth: .infinity)
                .accessibilityElement()
                .accessibilityLabel(alt)
                .accessibilityAddTraits(.isImage)
                .accessibilityIdentifier("guidePicture-\(name)")
        }
    }
}
