// Phase 485: the in-store scanner's camera (Phase 481's "The device limits", Dan's answers 2 and 8).
//
// The live road: VisionKit's DataScannerViewController where `isSupported` (an A12 or later; every iPhone on iOS 18,
// all but the 7th-generation iPad) and `isAvailable` (camera access, no Screen Time limit). It reads the tag's printed
// text on the phone, highlights what it read, and hands each line to ScanModel. `.accurate` quality for small print,
// the middle of the screen as the region of interest. Barcodes are not asked for: 1.0.9 uses none (Dan's answer 7),
// and a digit run read as text is dropped by the reader.
//
// The photo road: a still picture read by Vision's VNRecognizeTextRequest, Live Text's engine, in two passes: with
// language correction and our brand names as custom words (for the brand), then without correction (so "34DD" isn't
// "corrected"). It serves the iPad without live scanning, a camera that can't scan live, and "Choose a photo of a
// tag": the system photo picker (PHPickerViewController), which runs outside the app and needs no photo-library
// permission; the app receives only the one photo she picks. No picture is kept: each is read, then let go.
//
// The light: the live scanner has no light control of its own, and turning the torch on through AVCaptureDevice while
// it runs has frozen the preview in reports from iOS 16 on (Phase 481). Shown only where `ScanLight.offered`, for Dan's
// TestFlight test to settle; elsewhere the words say "move to better light" and the photo road is the low-light road.
//
// The stand-in (-scanStandIn <name>, Debug only, Phase 476's rule): a saved tag's lines in place of the camera, for the
// simulator, which has no live scanner. A Release build has none (ios/scan.test.js).

import AVFoundation
import PhotosUI
import SwiftUI
import UIKit
import Vision
import VisionKit

/// Whether this phone can scan live, and whether it may.
@MainActor
enum ScanDevice {
    /// The live scanner's hardware (an A12 or later).
    static var canScanLive: Bool { DataScannerViewController.isSupported }
    /// Camera access, and no Screen Time limit on it.
    static var mayScanLive: Bool { DataScannerViewController.isAvailable }
    /// Whether the camera can take a still picture at all (the simulator can't).
    static var hasCamera: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    enum Access { case allowed, notAsked, off }

    static var access: Access {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return .allowed
        case .notDetermined: return .notAsked
        default: return .off
        }
    }

    /// Asks iOS for the camera, once, with the Info.plist line.
    static func askForCamera() async -> Bool {
        await AVCaptureDevice.requestAccess(for: .video)
    }
}

/// The light, only where it is offered (see the top of this file).
enum ScanLight {
    /// Phase 481's proposal, for Dan's TestFlight test: offered, on a phone with a torch. If the preview freezes there,
    /// this becomes false and the scanner says "move to better light" instead.
    static let offered = true

    static var available: Bool {
        guard offered, let device = AVCaptureDevice.default(for: .video) else { return false }
        return device.hasTorch && device.isTorchAvailable
    }

    static func set(_ on: Bool) {
        guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else { return }
        do {
            try device.lockForConfiguration()
            device.torchMode = on ? .on : .off
            device.unlockForConfiguration()
        } catch {
            return
        }
    }
}

/// VisionKit's live scanner, reading the tag's text. Each line read is handed on once.
struct ScanLiveView: UIViewControllerRepresentable {
    var running: Bool
    var read: ([String]) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let scanner = DataScannerViewController(recognizedDataTypes: [.text()], qualityLevel: .accurate, recognizesMultipleItems: true,
                                                isHighFrameRateTrackingEnabled: false, isPinchToZoomEnabled: true, isGuidanceEnabled: false,
                                                isHighlightingEnabled: true)
        scanner.delegate = context.coordinator
        return scanner
    }

    func updateUIViewController(_ scanner: DataScannerViewController, context: Context) {
        context.coordinator.read = read
        if running, !scanner.isScanning {
            // The middle of the screen, where the hint says to hold the tag.
            let bounds = scanner.view.bounds
            if bounds.width > 0 { scanner.regionOfInterest = bounds.insetBy(dx: bounds.width * 0.06, dy: bounds.height * 0.18) }
            try? scanner.startScanning()
        } else if !running, scanner.isScanning {
            scanner.stopScanning()
        }
    }

    static func dismantleUIViewController(_ scanner: DataScannerViewController, coordinator: Coordinator) {
        scanner.stopScanning()
    }

    func makeCoordinator() -> Coordinator { Coordinator(read: read) }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        var read: ([String]) -> Void

        init(read: @escaping ([String]) -> Void) { self.read = read }

        private func hand(_ items: [RecognizedItem]) {
            let lines = items.compactMap { item -> String? in
                if case .text(let text) = item { return text.transcript }
                return nil
            }
            .flatMap { $0.components(separatedBy: .newlines) }
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
            if !lines.isEmpty { read(lines) }
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) { hand(allItems) }
        func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem]) { hand(allItems) }
    }
}

/// A still picture's text, read on the phone in two passes. The picture is not kept.
enum ScanStill {
    static func lines(in image: UIImage, brandNames: [String]) async -> [String] {
        guard let cgImage = image.cgImage else { return [] }
        let orientation = CGImagePropertyOrientation(image.imageOrientation)
        async let named = pass(cgImage, orientation: orientation, correction: true, words: brandNames)
        async let plain = pass(cgImage, orientation: orientation, correction: false, words: [])
        let all = await named + plain
        var seen = Set<String>()
        return all.filter { seen.insert($0).inserted }
    }

    private static func pass(_ image: CGImage, orientation: CGImagePropertyOrientation, correction: Bool, words: [String]) async -> [String] {
        await withCheckedContinuation { done in
            DispatchQueue.global(qos: .userInitiated).async {
                // Performed here, synchronously, and its results read once: the one place the answer comes back.
                let request = VNRecognizeTextRequest()
                request.recognitionLevel = .accurate
                request.usesLanguageCorrection = correction
                request.customWords = words
                let handler = VNImageRequestHandler(cgImage: image, orientation: orientation, options: [:])
                guard (try? handler.perform([request])) != nil else {
                    done.resume(returning: [])
                    return
                }
                done.resume(returning: (request.results ?? []).compactMap { $0.topCandidates(1).first?.string })
            }
        }
    }
}

private extension CGImagePropertyOrientation {
    init(_ orientation: UIImage.Orientation) {
        switch orientation {
        case .up: self = .up
        case .down: self = .down
        case .left: self = .left
        case .right: self = .right
        case .upMirrored: self = .upMirrored
        case .downMirrored: self = .downMirrored
        case .leftMirrored: self = .leftMirrored
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}

/// "Choose a photo of a tag": the system photo picker. It runs outside the app and needs no permission; the app gets
/// only the one photo she picks.
struct ScanPhotoPicker: UIViewControllerRepresentable {
    var picked: (UIImage?) -> Void

    func makeUIViewController(context: Context) -> PHPickerViewController {
        var config = PHPickerConfiguration()
        config.filter = .images
        config.selectionLimit = 1
        let picker = PHPickerViewController(configuration: config)
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: PHPickerViewController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(picked: picked) }

    final class Coordinator: NSObject, PHPickerViewControllerDelegate {
        let picked: (UIImage?) -> Void
        init(picked: @escaping (UIImage?) -> Void) { self.picked = picked }

        func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
            guard let provider = results.first?.itemProvider, provider.canLoadObject(ofClass: UIImage.self) else {
                picked(nil)
                return
            }
            provider.loadObject(ofClass: UIImage.self) { object, _ in
                let image = object as? UIImage
                DispatchQueue.main.async { self.picked(image) }
            }
        }
    }
}

/// "Take a photo of the tag": the camera, for a phone or iPad that can't scan live. The picture is read, never saved.
struct ScanTakePhoto: UIViewControllerRepresentable {
    var taken: (UIImage?) -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(taken: taken) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let taken: (UIImage?) -> Void
        init(taken: @escaping (UIImage?) -> Void) { self.taken = taken }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            taken(info[.originalImage] as? UIImage)
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { taken(nil) }
    }
}

#if DEBUG
/// Phase 485: the UI tests' stand-in for the camera (-scanStandIn <name>): the saved lines of one tag
/// (ShopTest/scan-tags.json, from ios/scan/stand-in-tags.json, staged in Debug builds only), handed to the scanner
/// as the live scanner would hand them. Text, never a picture.
enum ScanStandIn {
    static func lines(_ name: String) -> [String]? {
        let folder = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        guard let data = try? Data(contentsOf: folder.appendingPathComponent("ShopTest/scan-tags.json")),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let tags = object["tags"] as? [String: [String]] else { return nil }
        return tags[name]
    }

    /// The stand-in's tag for this launch, if any.
    @MainActor static var launchLines: [String]? {
        guard let name = AppTestLaunch.scanStandIn else { return nil }
        return lines(name)
    }
}
#endif
