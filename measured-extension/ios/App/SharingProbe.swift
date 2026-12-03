// Phase 419: what the UI tests drive to check her measurements are shared with
// the Safari extension. Debug builds only (a launch with -sharingProbe): in a
// Release build (TestFlight, the App Store) none of this is built.
//
// The pull requests' builds are unsigned, so they have no App Group, and
// Safari's own extension can't share with the app there at all (though the
// simulator's Safari can be driven to its popup). So the app stands in for Safari: a sheet holds the extension's own popup.html
// (read from the extension inside the app, as the Shop tab's card is), run as
// Safari runs it, not as the Shop tab does:
//
//   - at an address of its own (safari-web-extension://measuredsize-safari-probe/),
//     so src/browserCompat.js takes it for Safari's own extension and shares;
//   - with storage of its own, in memory, standing in for the storage Safari
//     keeps for the extension, which the app can't read;
//   - its chrome.runtime.sendNativeMessage answered by SharedMessages.answer(),
//     the very code the extension's handler runs (ios/Shared/), against the
//     app's shared record (in memory in a test launch).
//
// Closing the sheet is the app coming back to the front, so the app reconciles
// with the record then, as RootView does when it becomes active. "Open again"
// reloads popup.html, as reopening the popup does. The sheet's buttons fill the
// popup's own form and submit it, or press its "Delete my saved data" twice, in
// the page (popup.js's own handlers run); typing into a web view's fields has
// flaked in this project's runs (WebFieldTyping.swift).
//
// The line above the card (sharingProbeState) is what the tests read: which of
// the popup's views shows, its size, and the measurements in Safari's stand-in
// storage, as JSON.

import SwiftUI
import WebKit

#if DEBUG
@MainActor
final class SharingProbe: ObservableObject {
    static let base = "safari-web-extension://measuredsize-safari-probe/"
    /// Posted by My sizes' "Safari" button (MySizesView); RootView opens the sheet.
    static let openRequest = Notification.Name("MeasuredSharingProbeOpen")

    /// Safari's storage for the extension, in memory; never shared by the app (its own popup shares it).
    let safariStorage = ShopStorage(file: nil, sharing: nil, announces: false)
    let bridge: ShopBridge
    let card: ShopCard
    @Published private(set) var state = "{}"
    private var poll: Timer?

    init() {
        bridge = ShopBridge(storage: safariStorage)
        card = ShopCard(bridge: bridge, testHooks: ShopTestHooks.none())
        card.setupExtra = ", base: \"\(Self.base)\", nativeMessaging: true"
        let shared = ShopStorage.shared.sharing
        // Phase 469: and Saved bras, the app's own list, as Safari's handler reaches it through the App Group.
        let saved = ShopStorage.shared.savedBras
        // Phase 470: and the shape she chose, by the same route.
        let shape = ShopStorage.shared.sharedShape
        bridge.nativeAnswer = { message in
            guard SavedMessages.handles(message) else { return SharedMessages.answer(message, store: shared, saved: saved, shape: shape) }
            let record = shared?.read()
            let measuredAt = record.flatMap { $0.measurements != nil && $0.savedAt > 0 ? $0.savedAt : nil }
            let answer = SavedMessages.answer(message, list: saved, measuredAt: measuredAt)
            NotificationCenter.default.post(name: SavedBrasModel.didChange, object: nil)
            return answer
        }
    }

    /// The popup opens, as tapping the extension in Safari opens it.
    func open() {
        // A fresh line for a fresh popup, so a test never reads the last one's state.
        state = "{}"
        card.open()
        poll?.invalidate()
        poll = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: true) { [weak self] _ in
            Task { @MainActor in await self?.read() }
        }
    }

    func closed() {
        poll?.invalidate()
        poll = nil
        // Back in the app: as RootView does when the app comes to the front.
        ShopStorage.shared.reconcile()
    }

    /// Fills the popup's own form with these measurements (inches) and submits it.
    func save(_ underbust: String, _ bust: String) {
        run("""
        if (document.getElementById('formView').hidden) {
          document.getElementById('editButton').click();
          await new Promise((r) => setTimeout(r, 600));
        }
        document.getElementById('unitInches').click();
        document.getElementById('underbustInput').value = underbust;
        document.getElementById('bustInput').value = bust;
        document.getElementById('measurementForm').requestSubmit();
        return true;
        """, ["underbust": underbust, "bust": bust])
    }

    /// Phase 508 (SU-2): fills the popup's own form with these measurements and its waist and hips boxes (drawn by the
    /// popup with the swimUnderwear flag on, which a Debug launch with `-swimUnderwear on` hands it), and submits it.
    func save(_ underbust: String, _ bust: String, waist: String, hips: String) {
        run("""
        if (document.getElementById('formView').hidden) {
          document.getElementById('editButton').click();
          await new Promise((r) => setTimeout(r, 600));
        }
        document.getElementById('unitInches').click();
        document.getElementById('underbustInput').value = underbust;
        document.getElementById('bustInput').value = bust;
        const waistBox = document.getElementById('waistInput');
        const hipsBox = document.getElementById('hipsInput');
        if (!waistBox || !hipsBox) return false;
        waistBox.value = waist;
        hipsBox.value = hips;
        document.getElementById('measurementForm').requestSubmit();
        return true;
        """, ["underbust": underbust, "bust": bust, "waist": waist, "hips": hips])
    }

    /// Presses the popup's "Delete my saved data" twice, as she confirms it.
    func delete() {
        run("""
        if (document.getElementById('formView').hidden) {
          document.getElementById('editButton').click();
          await new Promise((r) => setTimeout(r, 600));
        }
        const button = document.getElementById('deleteDataButton');
        button.click();
        await new Promise((r) => setTimeout(r, 300));
        button.click();
        return true;
        """, [:])
    }

    private func run(_ script: String, _ arguments: [String: Any]) {
        card.view?.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page) { _ in }
    }

    private func read() async {
        guard let view = card.view else { return }
        let script = """
        const shown = (id) => { const el = document.getElementById(id); return !!el && !el.hidden; };
        return JSON.stringify({
          view: shown('saveConfirmation') ? 'saved' : shown('resultView') ? 'result' : shown('formView') ? 'form' : 'none',
          size: shown('resultView') ? (document.getElementById('sizeLabel').textContent || '') : '',
          privacy: (document.getElementById('privacyLine') || {}).textContent || ''
        });
        """
        let page: String = await withCheckedContinuation { done in
            view.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                done.resume(returning: ((try? result.get()) as? String) ?? "{}")
            }
        }
        var object = (try? JSONSerialization.jsonObject(with: Data(page.utf8)) as? [String: Any]) ?? [:]
        let local = safariStorage.get("local", ["measurements", ShopStorage.sharedAtKey])
        if let text = local["measurements"], let m = SharedMessages.clean(json: text),
           let u = m["underbust"] as? Double, let b = m["bust"] as? Double {
            object["saved"] = "\(Self.number(u))/\(Self.number(b))"
            // Phase 508: and the waist and hips Safari keeps, where any ("32/38/29/40.5"; "-" for one not kept).
            let extras = SharedMessages.optionalKeys.map { (m[$0.key] as? Double).map(Self.number) ?? "-" }
            if extras.contains(where: { $0 != "-" }) { object["saved"] = "\(Self.number(u))/\(Self.number(b))/" + extras.joined(separator: "/") }
        } else {
            object["saved"] = "none"
        }
        object["stamped"] = local[ShopStorage.sharedAtKey] != nil
        // How many times popup.html has loaded: "Open again" must show a higher number.
        object["loads"] = card.loads
        let data = (try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys, .withoutEscapingSlashes])) ?? Data()
        let text = String(data: data, encoding: .utf8) ?? "{}"
        if text != state { state = text }
    }

    private static func number(_ value: Double) -> String {
        value == value.rounded() ? String(Int(value)) : String(value)
    }
}

/// The stand-in's sheet: Done, the state line, the buttons, and the popup.
struct SharingProbeView: View {
    @ObservedObject var probe: SharingProbe
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("Safari (test stand-in)").font(.footnote.weight(.semibold))
                Spacer()
                Button("Open again") { probe.open() }.accessibilityIdentifier("sharingProbeReopen")
                Button("Done") { dismiss() }.fontWeight(.semibold).accessibilityIdentifier("sharingProbeDone")
            }
            HStack(spacing: 16) {
                Button("Save 34/40") { probe.save("34", "40") }.accessibilityIdentifier("sharingProbeSave3440")
                Button("Save 30/36") { probe.save("30", "36") }.accessibilityIdentifier("sharingProbeSave3036")
                // Phase 508: only with the flag on, so a flag-off run's sheet is as before.
                if AppFlags.swimUnderwear {
                    Button("Save 34/40/30/42") { probe.save("34", "40", waist: "30", hips: "42") }.accessibilityIdentifier("sharingProbeSaveWaistHips")
                }
                Button("Delete") { probe.delete() }.accessibilityIdentifier("sharingProbeDelete")
            }
            .font(.footnote)
            Text(probe.state)
                .font(.caption2.monospaced())
                .lineLimit(3)
                .accessibilityIdentifier("sharingProbeState")
            ShopCardHost(card: probe.card)
        }
        .padding(.horizontal, 12)
        .padding(.top, 12)
        .background(Color(red: 0xFB / 255, green: 0xEF / 255, blue: 0xEA / 255))
        .onAppear { probe.open() }
    }
}
#endif
