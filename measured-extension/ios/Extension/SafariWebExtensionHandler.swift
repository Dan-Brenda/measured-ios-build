// Phase 398: the Safari web extension's native side. The extension itself is
// the Chrome package's files (copied in by the build, ios/scripts/stage.js).
// It logs nothing.
//
// Phase 419: it answers the popup's one question and two notices about her
// measurements, shared with the app through the App Group's record
// (ios/Shared/SharedMeasurements.swift; the popup's half is
// src/browserCompat.js measuredSyncWithApp()). Safari sends it nothing else:
// content scripts can't reach it (Apple, "Messaging between the app and
// JavaScript in a Safari web extension"), and Safari's copy of the manifest
// adds nativeMessaging for the popup alone (ios/scripts/stage.js). Anything
// else is answered { ok: false }.
//
// Phase 452: and, in developer mode only, a page the popup saved for testing
// (ios/Shared/DeveloperCaptures.swift CaptureMessages), kept in the App Group's
// Captures folder for the app to list under About, "Saved for testing"; refused
// while developer mode is off.
//
// Phase 469: and Saved bras, one list for the app and Safari, one bra at a time
// (ios/Shared/SavedBras.swift; the popup's half is src/savedBras.js savedStoreFor()).

import Foundation
import SafariServices

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let message = item?.userInfo?[SFExtensionMessageKey]
        let response = NSExtensionItem()
        let answer: [String: Any]
        if CaptureMessages.handles(message) {
            answer = CaptureMessages.answer(message, store: CaptureStore.phone())
        } else if SavedMessages.handles(message) {
            let record = SharedMeasurements.phone()?.read()
            let measuredAt = record.flatMap { $0.measurements != nil && $0.savedAt > 0 ? $0.savedAt : nil }
            answer = SavedMessages.answer(message, list: SavedBras.phone(), measuredAt: measuredAt)
        } else {
            answer = SharedMessages.answer(message, store: SharedMeasurements.phone(), saved: SavedBras.phone(), shape: SharedShape.phone())
        }
        response.userInfo = [SFExtensionMessageKey: answer]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
