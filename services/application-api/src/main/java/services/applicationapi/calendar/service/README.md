# Calendar activity service

`CalendarActivityService` is the use-case interface; `CalendarActivityServiceImpl` validates and stores user-owned manual activities. Creation trims text, checks limits and control characters, and requires the end after the start. Lists reject invalid or overlong ranges. Reminder updates require ownership and return 404 for another user's or missing activity. Mutations are transactional and log stable IDs for debugging.

`CalendarReminderScheduler` is the entry point for any activity source. Call `synchronize` inside the transaction that creates or changes an activity, passing its stable source ID, start instant, title, recipient and registered inbox target. Manual activities use source `calendar_manual` and target `calendar_activity`. Enabling in-app reminders creates the configured one-day and one-hour schedules; disabling removes pending schedules. A late creation within the last hour gets one immediate reminder. Already processed schedules remain for deduplication.

`CalendarReminderDispatcher` polls due rows with row locks, calls `NotificationInboxWriter`, and marks each row processed in the same transaction. The stable notification event ID and inbox uniqueness prevent duplicate inbox entries after retries. Expired activities are marked processed without delivery. Email preference is stored but email delivery is not implemented.
