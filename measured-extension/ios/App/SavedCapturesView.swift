// Phase 452 (Dan, 2026-10-20): developer mode only. The pages saved for testing
// on this iPhone or iPad (ios/Shared/DeveloperCaptures.swift), from the Shop
// tab and from Safari's extension, each with what saved it (by hand, or the
// self-check that fired), for Dan to send to himself with the share sheet
// (AirDrop, Files or Mail). Opened from About when developer mode is on. The
// app sends nothing itself.

import SwiftUI
import UIKit

struct SavedCapturesView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var captures: [SavedCapture] = CaptureStore.phone()?.list() ?? []

    var body: some View {
        NavigationStack {
            List {
                if captures.isEmpty {
                    Text("No pages saved yet. In the Shop tab, open a bra, then the … menu, Save page for testing. In Safari, the card's developer tools have the same button.")
                        .foregroundStyle(Theme.soft)
                }
                ForEach(captures) { capture in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(capture.host)
                            .font(.headline)
                            .foregroundStyle(Theme.ink)
                        Text(capture.reason)
                            .font(.subheadline)
                            .foregroundStyle(Theme.ink)
                        Text("\(capture.road) · \(capture.savedAt.formatted(date: .abbreviated, time: .shortened)) · \(ByteCountFormatter.string(fromByteCount: Int64(capture.bytes), countStyle: .file))")
                            .font(.caption)
                            .foregroundStyle(Theme.soft)
                        ShareLink(item: capture.file) {
                            Label("Send", systemImage: "square.and.arrow.up")
                        }
                        .tint(Theme.rose)
                    }
                    .padding(.vertical, 2)
                    .accessibilityIdentifier("savedCapture")
                }
                .onDelete { offsets in
                    let store = CaptureStore.phone()
                    offsets.map { captures[$0] }.forEach { store?.delete($0) }
                    captures = store?.list() ?? []
                }
                if !captures.isEmpty {
                    Section {
                        ShareLink(items: captures.map { $0.file }) {
                            Label("Send all", systemImage: "square.and.arrow.up.on.square")
                        }
                        .tint(Theme.rose)
                        Button(role: .destructive) {
                            CaptureStore.phone()?.deleteAll()
                            captures = []
                        } label: {
                            Label("Delete all", systemImage: "trash")
                        }
                    } footer: {
                        Text("Each is the page as the card read it, with no measurements and nothing personal. Kept on this \(Device.name) until you delete it.")
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.page)
            .navigationTitle("Saved for testing")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .accessibilityIdentifier("savedCapturesDone")
                }
            }
        }
    }
}

/// The share sheet, for a file the app made (a page saved for testing in the Shop tab).
struct ActivityView: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
