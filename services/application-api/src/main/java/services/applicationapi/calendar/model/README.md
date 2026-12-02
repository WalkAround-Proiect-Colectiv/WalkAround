# Calendar models

`CalendarActivity` is a user-created entry; `CalendarSyncedActivity` is a persisted copy of a dated resource owned by another feature. A feature calls `CalendarActivitySync` with `CalendarSyncedActivityDraft`, including its stable source key and source activity ID. The calendar generates its own UUID and keeps reminder preferences when the source upserts changed details. `CalendarSyncResult` reports whether an upsert changed stored content, so unchanged calls do not emit realtime signals.

`CalendarReminderDraft` and `DueCalendarReminder` carry source-independent reminder details. `PendingCalendarChange` represents an outbox row waiting for Kafka publication. These models contain trusted server-side data; the HTTP response DTO exposes only the calendar fields needed by the client.

`DueCalendarReminder` includes separate in-app and email flags. `PendingCalendarEmail` carries the mail outbox ID, activity summary, reminder offset, attempt count, and verified identity email found for delivery; email addresses are never exposed in calendar API responses.
