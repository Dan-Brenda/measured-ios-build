// Phase 400: the Shop tab's relay. The extension's own files run in two web
// views: its page scripts in the store page (in an isolated world of their
// own, as an extension's content scripts are) and popup.html in the card.
// ios/shop/shop-bridge.js gives each one the extension calls it makes; this
// carries them between the two, keeps what the extension stores, and reads
// the extension's files from the Safari extension inside the app, so the Shop
// tab runs exactly the files Safari runs (one engine, no copies).
//
// Nothing here reads a page. The page scripts go into the store page only
// when the card asks, which happens only when she taps "Your size".

import Foundation
import UIKit
import WebKit

/// The Safari extension inside the app: the Chrome package's files, unchanged
/// (ios/scripts/check-bundle.js checks them byte for byte).
enum ExtensionFiles {
    static let folder: URL = (Bundle.main.builtInPlugInsURL ?? Bundle.main.bundleURL)
        .appendingPathComponent("MeasuredSizeExtension.appex", isDirectory: true)

    /// A file inside the extension, or nil for anything outside it.
    static func url(_ path: String) -> URL? {
        let parts = path.split(separator: "/").map(String.init)
        guard !parts.isEmpty, !parts.contains(".."), !parts.contains(".") else { return nil }
        let file = parts.reduce(folder) { $0.appendingPathComponent($1) }.standardizedFileURL
        guard file.path.hasPrefix(folder.standardizedFileURL.path + "/") else { return nil }
        return file
    }

    static func data(_ path: String) -> Data? { url(path).flatMap { try? Data(contentsOf: $0) } }
    static func text(_ path: String) -> String? { data(path).flatMap { String(data: $0, encoding: .utf8) } }

    static let manifestText: String = text("manifest.json") ?? "{}"
    static let manifest: [String: Any] = (try? JSONSerialization.jsonObject(with: Data(manifestText.utf8))) as? [String: Any] ?? [:]
}

/// The Shop tab's own files (ios/shop/, staged by ios/scripts/stage.js and
/// copied into the app's Shop/ folder by ios/scripts/copy-staged.sh).
enum ShopFiles {
    static let folder = (Bundle.main.resourceURL ?? Bundle.main.bundleURL).appendingPathComponent("Shop", isDirectory: true)
    static func data(_ name: String) -> Data? { try? Data(contentsOf: folder.appendingPathComponent(name)) }
    static let bridge: String = data("shop-bridge.js").flatMap { String(data: $0, encoding: .utf8) } ?? ""
    /// Phase 412: the size bar's reader, run in the card (ShopCard.readBar()).
    static let sizeBar: String = data("size-bar.js").flatMap { String(data: $0, encoding: .utf8) } ?? ""

    /// The bridge, with the setup line it reads first. Phase 419: `extra` adds to that line, for the UI tests'
    /// stand-in for Safari's own extension (SharingProbe.swift) only.
    static func bridgeSource(role: String, extra: String = "") -> String {
        let manifest = role == "popup" ? ExtensionFiles.manifestText : "null"
        return "var __measuredShopSetup = { role: \"\(role)\", manifest: \(manifest)\(extra) };\n\(bridge)\n;0;"
    }
}

/// What the extension stores, kept for the Shop tab. Her measurements, and
/// whether she has seen the badge's hint, stay on this iPhone between
/// launches, in one file the app writes, left out of backups. Everything else
/// the extension stores (the listing cache, its diagnostic record with page
/// addresses, a size she picked) lives only in memory and is gone when the
/// app closes, so the Shop tab keeps no history.
///
/// Phase 410: one store for the whole app (`shared`), so the measurements she
/// saves in the Shop tab's card and in My sizes are the same ones, in the same
/// file, in the extension's shape. A change to them is announced
/// (`didChange`), so each tab shows the measurements the other saved.
///
/// Phase 419: and the Safari extension's (Dan's decision at the 410 merge).
/// Each save of her measurements, and "Delete my saved data", is written to the
/// record the app and the extension share (ios/Shared/SharedMeasurements.swift)
/// with its time; as the app opens and each time it comes back to the front
/// (`reconcile()`, from RootView), a newer record from Safari is taken: her
/// measurements, or everything deleted, as the app's own button deletes it. The
/// most recent save wins. The file also keeps the time of the app's last save,
/// delete or taken record (`sharedAt`), which the card never sees.
///
/// Phase 460 (Dan's brief, app features): the file also keeps the size she wears now
/// (`measuredWearNow`, src/measuredNotes.js WEAR_NOW_KEY, the extension's own key), set
/// from Home or My sizes, so the Shop tab's card shows the same line; and `sharedAt`, with
/// her measurements saved, is when she measured (`measuredAt`), for Home's quiet line six
/// months on. "Delete my saved data" deletes both with everything else.
///
/// Phase 469: Saved bras are not in this file: one list with Safari's extension, in the App
/// Group (`savedBras`, ios/Shared/SavedBras.swift). "Delete my saved data" here deletes it at
/// once; one made in Safari has deleted it already (SharedMessages' "delete").
final class ShopStorage {
    static let keptKeys: Set<String> = ["measurements", "measuredBadgeHintSeen", "measuredWearNow"]
    /// Phase 460: the size she wears now, as the extension stores it ({"band":34,"cup":"C"}).
    static let wearNowKey = "measuredWearNow"
    static let didChange = Notification.Name("MeasuredSavedMeasurementsChanged")
    /// Phase 412: "Delete my saved data" cleared everything, so the Shop tab's
    /// remembered stores go too (ShopPlaces).
    static let didClear = Notification.Name("MeasuredSavedDataCleared")
    /// Phase 419: the file's key for `sharedAt`, never one of the extension's.
    static let sharedAtKey = "measuredSharedAt"
    /// The app's one store. A UI test or survey launch (Debug only) keeps
    /// nothing on disk (AppTestLaunch, MySizesProbe.swift), and its shared
    /// record is in memory too.
    @MainActor static let shared: ShopStorage = {
        let storage = ShopStorage(file: AppTestLaunch.keepsNothing ? nil : defaultFile,
                                  sharing: AppTestLaunch.keepsNothing ? SharedMeasurements.inMemory() : SharedMeasurements.phone(),
                                  sharedShape: AppTestLaunch.keepsNothing ? SharedShape.inMemory() : (SharedShape.phone() ?? SharedShape.inMemory()),
                                  savedBras: AppTestLaunch.keepsNothing ? SavedBras.at(nil) : (SavedBras.phone() ?? SavedBras.at(defaultSavedBrasFile)))
        // Phase 419: the remembered stores listen for a delete before the first reconcile, which may take one made in Safari.
        _ = ShopPlaces.shared
        // Phase 520 (the 1.1.0 audit, F8.1): and today's scanned tags, which listened only once the scanner had opened, so a
        // delete before then (here, or in Safari and taken now) left them, with her size, on the phone.
        _ = ScannedToday.shared
        storage.reconcile()
        AppTestLaunch.prepare(storage)
        return storage
    }()
    private var areas: [String: [String: String]] = ["local": [:], "session": [:]]
    private let file: URL?
    /// Phase 419: the record shared with the Safari extension; nil where the build has no App Group.
    let sharing: SharedMeasurements?
    /// Phase 469: Saved bras, the one list; nil for the UI tests' stand-in for Safari's storage, which keeps none.
    let savedBras: SavedBras?
    /// Phase 470: the shape chosen in the Breast shape guide, shared with Safari; nothing that sizes a bra reads it.
    let sharedShape: SharedShape?
    /// Phase 419: whether its changes are announced to the app's tabs; the UI tests' stand-in for Safari's storage
    /// (SharingProbe.swift) is not the app's, so it announces nothing.
    private let announces: Bool
    /// Phase 419: when her measurements were last saved or deleted here, or last taken from Safari; nil until then.
    private var sharedAt: Double?

    init(file: URL?, sharing: SharedMeasurements? = nil, sharedShape: SharedShape? = nil, savedBras: SavedBras? = nil, announces: Bool = true) {
        self.sharedShape = sharedShape
        self.file = file
        self.sharing = sharing
        self.savedBras = savedBras
        self.announces = announces
        guard let file, let data = try? Data(contentsOf: file),
              let saved = try? JSONSerialization.jsonObject(with: data) as? [String: String] else { return }
        areas["local"] = saved.filter { Self.keptKeys.contains($0.key) }
        sharedAt = saved[Self.sharedAtKey].flatMap { Double($0) }
    }

    /// Application Support/shop-measurements.json, made on the first save.
    static var defaultFile: URL? {
        try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("shop-measurements.json")
    }

    /// Phase 469: Saved bras where a build has no App Group (the pull requests' simulator builds).
    static var defaultSavedBrasFile: URL? {
        try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent(SavedBras.fileName)
    }

    func get(_ area: String, _ keys: [String]?) -> [String: String] {
        var values = areas[area] ?? [:]
        // Phase 452: the app's developer switch (About), read by the card and the page scripts as the
        // extension's own measuredDevMode (DeveloperCaptures.swift); never kept in the file.
        if area == "local", DeveloperMode.isOn { values[DeveloperMode.storageKey] = "true" }
        guard let keys else { return values }
        return values.filter { keys.contains($0.key) }
    }

    func set(_ area: String, _ items: [String: String]) {
        guard areas[area] != nil else { return }
        let before = measurements
        for (key, value) in items { areas[area]?[key] = value }
        if area == "local", items.keys.contains(where: Self.keptKeys.contains) { save(since: before) }
    }

    func remove(_ area: String, _ keys: [String]) {
        guard areas[area] != nil else { return }
        let before = measurements
        keys.forEach { areas[area]?.removeValue(forKey: $0) }
        if area == "local", keys.contains(where: Self.keptKeys.contains) { save(since: before) }
    }

    func clear(_ area: String) {
        guard areas[area] != nil else { return }
        let before = measurements
        areas[area] = [:]
        if area == "local" {
            // Phase 419: deleted in Safari too. Phase 469: and Saved bras, the one list, at once.
            share(SharedRecord(savedAt: SharedMeasurements.now, measurements: nil, from: "app"))
            savedBras?.clear()
            // Phase 470: and the shape she chose.
            sharedShape?.clear(at: SharedMeasurements.now)
            save(since: before, sharing: false)
            announce(Self.didClear)
        }
    }

    /// Whether she has saved measurements.
    var hasMeasurements: Bool { measurements != nil }

    /// Phase 460: when she saved the measurements she has, here or in Safari, in milliseconds; nil for
    /// measurements saved before Phase 419, whose time no one kept, or with none saved.
    var measuredAt: Double? {
        guard measurements != nil, let at = sharedAt, at > 0 else { return nil }
        return at
    }

    #if DEBUG
    /// Phase 460: the UI tests' measurements, saved this many days ago (-myMeasuredDaysAgo, MySizesProbe.swift), and
    /// shared as of then, so bringing the app level with the shared record keeps that time.
    func seed(measurements json: String, daysAgo days: Double) {
        areas["local"]?["measurements"] = json
        share(SharedRecord(savedAt: SharedMeasurements.now - days * 86_400_000, measurements: json, from: "app"))
        writeFile()
    }
    #endif

    private var measurements: String? { areas["local"]?["measurements"] }

    /// Phase 470: her measurements in the words a report uses, only if she ticks the box (src/wrongSizeReport.js measurementsForReport()).
    /// Phase 520 (the 1.1.0 audit; RULEBOOK words N22): with her waist and hips where saved, for a swim or underwear item.
    func measurementsForReport(withWaistHips: Bool) -> String? {
        guard let measurements, let object = SharedMessages.clean(json: measurements) else { return nil }
        return SavedBra.reportWords(object, withWaistHips: withWaistHips)
    }

    /// Phase 419: brings the app level with the record shared with Safari, as the app opens and each time it comes
    /// back to the front. A newer record is taken: her measurements (a size chosen against the old ones dropped, as
    /// the extension's form drops it), or, deleted in Safari, everything the app keeps, as its own button deletes it.
    /// When the app's own state is the newer (no record yet, or a write that never landed), it is shared.
    /// Measurements saved before Phase 419 have no time: shared as of 0, the first side to share them is kept.
    func reconcile() {
        guard let sharing else { return }
        let record = sharing.read()
        let mine = sharedAt ?? -1
        if let record, record.savedAt > mine {
            take(record)
        } else if let record, record.savedAt == mine {
            return
        } else if let current = measurements {
            let at = sharedAt ?? 0
            share(SharedRecord(savedAt: at, measurements: current, from: "app"))
            writeFile()
        } else if let at = sharedAt {
            share(SharedRecord(savedAt: at, measurements: nil, from: "app"))
        }
    }

    private func take(_ record: SharedRecord) {
        sharedAt = record.savedAt
        guard let incoming = record.measurements else {
            // Deleted in Safari: everything the app keeps, as its own "Delete my saved data" deletes it.
            let before = measurements
            areas["local"] = [:]
            areas["session"] = [:]
            save(since: before, sharing: false)
            announce(Self.didClear)
            return
        }
        guard incoming != measurements else { return writeFile() }
        let before = measurements
        areas["local"]?["measurements"] = incoming
        areas["session"]?.removeValue(forKey: "measuredSizeOverrides")
        save(since: before, sharing: false)
    }

    /// Phase 419: written to the record shared with Safari, and its time kept as the app's own.
    private func share(_ record: SharedRecord) {
        sharedAt = record.savedAt
        sharing?.write(record)
    }

    /// Written to the file; announced only when her measurements changed. The
    /// card also keeps whether she has seen the badge hint, which it writes
    /// 4.5 seconds after it first draws: announced, that reset the size bar to
    /// "Find my size" under her (PR #351's first iOS run). Phase 419: a change
    /// to her measurements made here is shared with Safari, with its time.
    private func save(since before: String?, sharing: Bool = true) {
        if measurements != before {
            if sharing {
                share(SharedRecord(savedAt: SharedMeasurements.now, measurements: measurements, from: "app"))
            }
            announce(Self.didChange)
        }
        writeFile()
    }

    private func announce(_ name: Notification.Name) {
        if announces { NotificationCenter.default.post(name: name, object: self) }
    }

    private func writeFile() {
        guard var file else { return }
        var kept = (areas["local"] ?? [:]).filter { Self.keptKeys.contains($0.key) }
        if kept.isEmpty && sharedAt == nil {
            try? FileManager.default.removeItem(at: file)
            return
        }
        if let sharedAt { kept[Self.sharedAtKey] = String(format: "%.0f", sharedAt) }
        guard let data = try? JSONSerialization.data(withJSONObject: kept, options: [.sortedKeys]) else { return }
        try? data.write(to: file, options: [.atomic, .completeFileProtection])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? file.setResourceValues(values)
    }
}

/// The manifest's declared content scripts, which the extension runs without a
/// tap on two sites: the page scripts on *.gap.com (the size chart's frame) and
/// Target's stock listener, in the page's own world. The Shop tab runs them on
/// the same sites, from the same files.
struct DeclaredScripts {
    struct Entry {
        let hosts: [String]       // "*.gap.com" or "www.target.com"
        let files: [String]
        let atStart: Bool
        let allFrames: Bool
        let mainWorld: Bool
    }

    let entries: [Entry]

    init(manifest: [String: Any]) {
        let raw = manifest["content_scripts"] as? [[String: Any]] ?? []
        entries = raw.map { entry in
            let matches = entry["matches"] as? [String] ?? []
            return Entry(
                hosts: matches.compactMap { pattern in
                    guard let start = pattern.range(of: "://") else { return nil }
                    return String(pattern[start.upperBound...].prefix { $0 != "/" })
                },
                files: entry["js"] as? [String] ?? [],
                atStart: (entry["run_at"] as? String) == "document_start",
                allFrames: entry["all_frames"] as? Bool ?? false,
                mainWorld: (entry["world"] as? String) == "MAIN"
            )
        }
    }

    func entries(for host: String) -> [Entry] {
        let host = host.lowercased()
        return entries.filter { entry in
            entry.hosts.contains { pattern in
                if pattern.hasPrefix("*.") {
                    let base = String(pattern.dropFirst(2))
                    return host == base || host.hasSuffix("." + base)
                }
                return host == pattern
            }
        }
    }
}

@MainActor
final class ShopBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let pageHandler = "measuredShop"
    static let popupHandler = "measuredPopup"
    static let noReceiver = "Could not establish connection. Receiving end does not exist."
    static let noResponse = "The message port closed before a response was received."

    /// The isolated world the page scripts run in, as an extension's content scripts run in theirs.
    let world = WKContentWorld.world(name: "MeasuredSize")
    let storage: ShopStorage
    let declared = DeclaredScripts(manifest: ExtensionFiles.manifest)

    weak var store: WKWebView?
    weak var card: WKWebView?
    /// The store page's address and whether it is loading, for chrome.tabs.
    var tabInfo: () -> (url: String, title: String, loading: Bool) = { ("", "", false) }
    /// A link the card opens: a listing goes to the store page, an email to Mail.
    var openLink: (URL) -> Void = { _ in }
    /// Phase 418: the card closing itself (popup.js calls window.close() once "Show me
    /// on the page" has outlined her size on the store's page), as a popup closes.
    var closeCard: () -> Void = {}
    /// Phase 444: the store page changed under the card it answered, and the card is reading it again.
    var pageChanged: () -> Void = {}
    /// Phase 531: a size chart came into the store page after the card read it (her size guide, opened), and the
    /// card redrew with another answer (popup.js renderGarmentCard()).
    var cardRedrawn: () -> Void = {}
    /// Phase 419: the answer to the card's chrome.runtime.sendNativeMessage, which only the UI tests' stand-in for
    /// Safari's own extension has (SharingProbe.swift); the Shop tab's card never calls it.
    var nativeAnswer: ((Any?) -> [String: Any])?
    /// Phase 452: a page the card saved for testing was kept (developer mode only), and whether the card asked
    /// for the share sheet ("Save page for testing" did; a self-check didn't).
    var captureSaved: (SavedCapture, Bool) -> Void = { _, _ in }

    init(storage: ShopStorage) {
        self.storage = storage
    }

    // MARK: The store page's user scripts

    /// Sets the store page's scripts for a page about to load on `host`: the
    /// declared scripts the manifest names for that site, and nothing anywhere
    /// else. Called before each main-frame navigation.
    func prepareUserScripts(for host: String, in controller: WKUserContentController) {
        controller.removeAllUserScripts()
        for entry in declared.entries(for: host) {
            let time: WKUserScriptInjectionTime = entry.atStart ? .atDocumentStart : .atDocumentEnd
            let target: WKContentWorld = entry.mainWorld ? .page : world
            if !entry.mainWorld {
                controller.addUserScript(WKUserScript(source: ShopFiles.bridgeSource(role: "page"), injectionTime: time, forMainFrameOnly: !entry.allFrames, in: world))
            }
            for file in entry.files {
                guard let source = ExtensionFiles.text(file) else { continue }
                controller.addUserScript(WKUserScript(source: source, injectionTime: time, forMainFrameOnly: !entry.allFrames, in: target))
            }
        }
    }

    // MARK: Messages from the two halves of the bridge

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let op = body["op"] as? String else {
            replyHandler(nil, "unreadable message")
            return
        }
        let fromPopup = message.name == Self.popupHandler
        switch op {
        case "storage":
            replyHandler(handleStorage(body), nil)
        case "file" where !fromPopup:
            // The extension's own data, as fetch(chrome.runtime.getURL('brands.json')) asks for it.
            let path = body["path"] as? String ?? ""
            if path.hasSuffix(".json"), let text = ExtensionFiles.text(path) { replyHandler(text, nil) } else { replyHandler(nil, "not found") }
        case "port.post":
            let id = body["portId"] as? String ?? ""
            let json = body["message"] as? String ?? "null"
            if fromPopup { callPage("__measuredShop.portMessage(portId, message); return true;", ["portId": id, "message": json]) { _ in } }
            else { callCard("__measuredShop.portMessage(portId, message); return true;", ["portId": id, "message": json]) }
            // Phase 444: the page told the card it changed (content.js watchForPageChange()); the card
            // starts over (popup.js pageChangedUnderCard()), so the bar is read again from it.
            if !fromPopup, json.contains("\"MEASURED_PAGE_CHANGED\"") { pageChanged() }
            // Phase 531: the card redrew in place for a chart the page gained; the bar is read again from it.
            if fromPopup, json.contains("\"MEASURED_CARD_REDRAWN\"") { cardRedrawn() }
            replyHandler(true, nil)
        case "port.disconnect":
            let id = body["portId"] as? String ?? ""
            if fromPopup { callPage("__measuredShop.portDisconnect(portId); return true;", ["portId": id]) { _ in } }
            else { callCard("__measuredShop.portDisconnect(portId); return true;", ["portId": id]) }
            replyHandler(true, nil)
        case "tab" where fromPopup:
            let tab = tabInfo()
            replyHandler(["id": 1, "windowId": 1, "active": true, "url": tab.url, "title": tab.title, "status": tab.loading ? "loading" : "complete"], nil)
        case "sendMessage" where fromPopup:
            callPage("return await __measuredShop.dispatch(message);", ["message": body["message"] as? String ?? "null"]) { result in
                switch result {
                case .success(let value): replyHandler(value as? String ?? "{}", nil)
                case .failure(let error): replyHandler(nil, Self.describe(error))
                }
            }
        case "connect" where fromPopup:
            callPage("return __measuredShop.connect(portId, name);", ["portId": body["portId"] as? String ?? "", "name": body["name"] as? String ?? ""]) { result in
                if case .success(let value) = result, (value as? Bool) == true { replyHandler(true, nil) } else { replyHandler(false, nil) }
            }
        case "execute" where fromPopup:
            // A function of the extension's own (src/pageScripts.js), run in the
            // page scripts' world as chrome.scripting.executeScript runs it.
            // The world is there before any page script is (popup.js claims the
            // page with one before injecting), so this needs no bridge.
            let source = body["func"] as? String ?? "() => undefined"
            callPage("const f = (\(source));\nreturn JSON.stringify({ result: await f(...JSON.parse(args)) });", ["args": body["args"] as? String ?? "[]"], needsBridge: false) { result in
                switch result {
                case .success(let value): replyHandler(value as? String ?? "{}", nil)
                case .failure(let error): replyHandler(nil, Self.describe(error))
                }
            }
        case "inject" where fromPopup:
            let files = body["files"] as? [String] ?? []
            // Phase 450: the manifest's page-world scripts (Target's stock listener), put on the page again at
            // the card's ask in the page's own world, as chrome.scripting.executeScript({ world: "MAIN" }) puts
            // them; only files the manifest declares for that world and this page's site.
            if (body["world"] as? String == "MAIN") {
                injectInPage(files) { error in replyHandler(error == nil ? true : nil, error) }
            } else {
                inject(files) { error in replyHandler(error == nil ? true : nil, error) }
            }
        case "saved" where fromPopup:
            // Phase 469: the Shop tab's card changing Saved bras, by the messages Safari's extension sends its handler.
            let answer = SavedMessages.answer(body["message"], list: storage.savedBras, measuredAt: storage.measuredAt)
            NotificationCenter.default.post(name: SavedBrasModel.didChange, object: nil)
            replyHandler(answer, nil)
        case "shape" where fromPopup:
            // Phase 470 (Dan's addendum): the Shop tab's card, her shape, the one record the app's own screens show.
            let answer = SharedMessages.shapeAnswer(body["message"], shape: storage.sharedShape)
            let message = body["message"] as? [String: Any]
            if message?["op"] as? String == "shapeSave" {
                if message?["shape"] is String { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
                NotificationCenter.default.post(name: ShapeGuideModel.didChange, object: nil)
            }
            replyHandler(answer, nil)
        case "native" where fromPopup:
            // Phase 452: a page the card saved for testing, in developer mode (refused otherwise), kept as
            // Safari's extension keeps one (DeveloperCaptures.swift).
            if CaptureMessages.handles(body["message"]) {
                replyHandler(CaptureMessages.answer(body["message"], store: CaptureStore.phone(), saved: { [weak self] kept, share in self?.captureSaved(kept, share) }), nil)
                return
            }
            // Phase 419: as Safari hands the popup's message to the extension's handler.
            replyHandler(nativeAnswer?(body["message"]) ?? ["ok": false], nil)
        case "open" where fromPopup:
            if let url = URL(string: body["url"] as? String ?? "") { openLink(url) }
            replyHandler(true, nil)
        case "close" where fromPopup:
            closeCard()
            replyHandler(true, nil)
        default:
            replyHandler(nil, "unknown call \(op)")
        }
    }

    private func handleStorage(_ body: [String: Any]) -> Any? {
        let area = body["area"] as? String ?? "local"
        switch body["action"] as? String {
        case "get": return storage.get(area, body["keys"] as? [String])
        case "set": storage.set(area, body["items"] as? [String: String] ?? [:])
        case "remove": storage.remove(area, body["keys"] as? [String] ?? [])
        case "clear": storage.clear(area)
        default: break
        }
        return true
    }

    /// The page scripts, put on the store page's top frame in order, after the
    /// bridge, as chrome.scripting.executeScript({ files }) puts them.
    private func inject(_ files: [String], done: @escaping (String?) -> Void) {
        guard let store else { return done(Self.noReceiver) }
        var sources = [ShopFiles.bridgeSource(role: "page")]
        for file in files {
            guard file.hasSuffix(".js"), let source = ExtensionFiles.text(file) else { return done("Could not load file: '\(file)'.") }
            sources.append(source + "\n;0;")
        }
        func next(_ index: Int) {
            guard index < sources.count else { return done(nil) }
            store.evaluateJavaScript(sources[index], in: nil, in: world) { result in
                if case .failure(let error) = result, index > 0 { return done(Self.describe(error)) }
                next(index + 1)
            }
        }
        next(0)
    }

    /// Phase 450: the manifest's page-world files for the store page's site, in the page's own world, with no
    /// bridge (they make no extension call). A file the manifest doesn't declare for that world there is refused.
    private func injectInPage(_ files: [String], done: @escaping (String?) -> Void) {
        guard let store else { return done(Self.noReceiver) }
        let host = store.url?.host ?? ""
        let allowed = Set(declared.entries(for: host).filter { $0.mainWorld }.flatMap { $0.files })
        var sources: [String] = []
        for file in files {
            guard allowed.contains(file), let source = ExtensionFiles.text(file) else { return done("Could not load file: '\(file)'.") }
            sources.append(source + "\n;0;")
        }
        func next(_ index: Int) {
            guard index < sources.count else { return done(nil) }
            store.evaluateJavaScript(sources[index], in: nil, in: .page) { result in
                if case .failure(let error) = result { return done(Self.describe(error)) }
                next(index + 1)
            }
        }
        next(0)
    }

    // MARK: Phase 452: "Save page for testing", from the "…" menu

    /// The page the store tab shows, captured and scrubbed by src/pageCapture.js in the page scripts' world (put
    /// there first, with the scrub it needs), as the card's developer tools capture it; developer mode only.
    /// Completes with the capture's answer: { ok, name, encoding, data, bytes, summary } or { ok: false, reason }.
    func capturePage(completion: @escaping ([String: Any]) -> Void) {
        guard DeveloperMode.isOn else { return completion(["ok": false, "reason": "developer mode is off"]) }
        inject(["src/pageCaptureLib.js", "src/pageCapture.js"]) { [weak self] error in
            guard let self else { return }
            if let error { return completion(["ok": false, "reason": error]) }
            let version = (ExtensionFiles.manifest["version"] as? String) ?? ""
            self.callPage("return JSON.stringify(await __measuredCapturePage({ road: 'shop-tab', trigger: { kind: 'button' }, extensionVersion: version }));",
                          ["version": version], needsBridge: false) { result in
                guard case .success(let value) = result, let json = value as? String, let data = json.data(using: .utf8),
                      let answer = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                    return completion(["ok": false, "reason": "the page gave no capture"])
                }
                completion(answer)
            }
        }
    }

    // MARK: Calls into the two pages

    private func callPage(_ body: String, _ arguments: [String: Any], needsBridge: Bool = true, completion: @escaping (Result<Any, Error>) -> Void) {
        guard let store else { return completion(.failure(NSError(domain: "MeasuredShop", code: 1, userInfo: [NSLocalizedDescriptionKey: Self.noReceiver]))) }
        let guarded = needsBridge
            ? "if (typeof __measuredShop === 'undefined' || __measuredShop.role !== 'page') throw new Error(\"\(Self.noReceiver)\");\n\(body)"
            : body
        store.callAsyncJavaScript(guarded, arguments: arguments, in: nil, in: world) { completion($0) }
    }

    private func callCard(_ body: String, _ arguments: [String: Any]) {
        let guarded = "if (typeof __measuredShop === 'undefined' || __measuredShop.role !== 'popup') return false;\n\(body)"
        card?.callAsyncJavaScript(guarded, arguments: arguments, in: nil, in: .page) { _ in }
    }

    /// The store page moved to another document: its scripts are gone, so the
    /// card's ports close, as they do when a tab navigates.
    func storeNavigated() {
        callCard("__measuredShop.disconnectAll(); return true;", [:])
    }

    /// The card closed or reloaded: the page's ends of its ports close.
    func cardWentAway() {
        callPage("__measuredShop.disconnectAll(); return true;", [:]) { _ in }
    }

    static func describe(_ error: Error) -> String {
        let info = (error as NSError).userInfo
        let message = (info["WKJavaScriptExceptionMessage"] as? String) ?? error.localizedDescription
        if message.contains("message port closed") { return noResponse }
        if message.contains("Receiving end does not exist") || message.contains("__measuredShop") { return noReceiver }
        return message
    }
}
