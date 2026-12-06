// Phase 460 (Dan's brief, app features, item 3, 2026-10-22, and his coordinator's
// addendum of 2026-10-24, items 7 to 10 and 12): a reminder to re-measure.
// Optional and off unless she turns it on (About, "Reminders"). One local
// notification at a time, never repeating on its own: set for 3, 6 or 12 months
// (her choice) after she last updated her measurements, at 10 am her time, under
// one fixed identifier, so there is never more than one pending. Each time she
// updates her measurements (ShopStorage.didChange) it is set again. Set on the
// phone with UNUserNotificationCenter: no server, no push, no background mode, no
// new capability, entitlement or Info.plist key; nothing leaves the phone.
//
// Permission is asked for only at the moment she turns it on. Declined, the
// switch goes back off and About says so once, with a button to the app's page
// in Settings; it never asks again on its own. Its words never show her size or
// measurements (it can appear on a lock screen). Tapping it opens "Update
// measurements" on Home. Turning it off removes it, and so does "Delete my saved
// data" (ShopStorage.didClear), in the app or in Safari. The setting is
// ShopPlaces' (the remembered stores' file), a number.

import Combine
import Foundation
import UserNotifications

@MainActor
final class MeasureReminder: NSObject, ObservableObject {
    /// The months she can choose between; 6 unless she picks another.
    nonisolated static let choices = [3, 6, 12]
    nonisolated static let standard = 6
    /// The one notification's identifier: set again replaces it, cancelled removes it.
    nonisolated static let identifier = "measuredRemeasure"
    /// The addendum, item 9: no size and no measurements in it.
    nonisolated static let title = "Time to re-measure?"
    nonisolated static let body = "Your sizes update everywhere in Measured Size."
    /// The addendum, item 7: at 10 am, her time.
    nonisolated static let hour = 10

    static let shared = MeasureReminder()

    /// Set when she taps the reminder: Home opens "Update measurements" and clears it.
    @Published var opensUpdate = false
    /// Whether iOS said no when she turned it on (About says so, with a button to Settings).
    @Published private(set) var refused = false
    /// What is pending, for the UI tests (a test launch's About shows it): "2027-04-24 10:00", or nil.
    @Published private(set) var scheduled: String?

    private let places: ShopPlaces
    private var watchers: [NSObjectProtocol] = []

    private init(places: ShopPlaces = .shared) {
        self.places = places
        super.init()
        UNUserNotificationCenter.current().delegate = self
        watchers.append(NotificationCenter.default.addObserver(forName: ShopStorage.didClear, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.cancel() }
        })
        watchers.append(NotificationCenter.default.addObserver(forName: ShopStorage.didChange, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.measured() }
        })
        // Off here (a first launch, or deleted while the app was closed): nothing left pending.
        if places.reminderMonths == nil { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [Self.identifier]) }
        Task { await refreshScheduled() }
    }

    /// Her setting: this many months after she last measured, or nil when off.
    var months: Int? { places.reminderMonths }

    /// She turned it on, or chose other months: asks iOS for permission now (only the first time
    /// does iOS show its question), then sets it. Declined, it stays off.
    func turnOn(months: Int) async {
        let chosen = Self.choices.contains(months) ? months : Self.standard
        let center = UNUserNotificationCenter.current()
        let allowed = (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
        guard allowed else {
            refused = true
            places.setReminder(months: nil)
            await refreshScheduled()
            return
        }
        refused = false
        places.setReminder(months: chosen)
        await schedule(months: chosen)
    }

    /// She turned it off: nothing pending, nothing kept.
    func turnOff() {
        refused = false
        cancel()
    }

    /// Off, and the pending reminder removed ("Delete my saved data" too).
    func cancel() {
        places.setReminder(months: nil)
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.identifier])
        center.removeDeliveredNotifications(withIdentifiers: [Self.identifier])
        scheduled = nil
    }

    /// New measurements: a reminder that is on is set again, from now.
    func measured() {
        guard let months, ShopStorage.shared.hasMeasurements else { return }
        Task { await schedule(months: months) }
    }

    /// When it comes: `months` after she measured, at 10 am; where that has passed, the next 10 am.
    nonisolated static func fireDate(measuredAt: Date, months: Int, now: Date, calendar: Calendar = .current) -> Date {
        let later = calendar.date(byAdding: .month, value: months, to: measuredAt) ?? measuredAt
        var due = calendar.date(bySettingHour: hour, minute: 0, second: 0, of: later) ?? later
        if due <= now {
            due = calendar.date(bySettingHour: hour, minute: 0, second: 0, of: now) ?? now
            if due <= now { due = calendar.date(byAdding: .day, value: 1, to: due) ?? due }
        }
        return due
    }

    private func schedule(months: Int) async {
        let measured = MySizesModel.measuredAt(storage: ShopStorage.shared, places: places).map { Date(timeIntervalSince1970: $0 / 1000) } ?? Date()
        let due = Self.fireDate(measuredAt: measured, months: months, now: Date())
        let content = UNMutableNotificationContent()
        content.title = Self.title
        content.body = Self.body
        content.sound = .default
        // Her own calendar and time zone: 10 am wherever she is that day.
        let when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: due)
        let trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
        let request = UNNotificationRequest(identifier: Self.identifier, content: content, trigger: trigger)
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.identifier])
        // Turned off, or her data deleted, since this was asked for: nothing is added.
        guard places.reminderMonths == months else { return await refreshScheduled() }
        try? await center.add(request)
        await refreshScheduled()
    }

    private func refreshScheduled() async {
        let pending = await UNUserNotificationCenter.current().pendingNotificationRequests()
        let mine = pending.filter { $0.identifier == Self.identifier }
        guard let trigger = mine.first?.trigger as? UNCalendarNotificationTrigger, let next = trigger.nextTriggerDate() else {
            scheduled = nil
            return
        }
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd HH:mm"
        scheduled = "\(format.string(from: next))\(mine.count == 1 && !trigger.repeats ? "" : " (more than one, or repeating)")"
    }
}

extension MeasureReminder: UNUserNotificationCenterDelegate {
    /// Tapped: Home, with "Update measurements" open.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                            withCompletionHandler completionHandler: @escaping () -> Void) {
        let ours = response.notification.request.identifier == Self.identifier
        Task { @MainActor in
            if ours { MeasureReminder.shared.opensUpdate = true }
            completionHandler()
        }
    }

    /// With the app open, it still shows.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                            withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }
}
