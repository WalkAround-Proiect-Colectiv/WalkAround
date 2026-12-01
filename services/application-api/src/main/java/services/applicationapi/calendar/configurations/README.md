# Calendar reminder settings

`CalendarReminderProperties` binds `app.calendar.reminders` from `application.yaml`. The offset list defaults to one hour and one day; poll interval defaults to one minute and batch size to 50. The matching environment keys are `CALENDAR_REMINDER_OFFSETS`, `CALENDAR_REMINDER_POLL_INTERVAL`, and `CALENDAR_REMINDER_BATCH_SIZE`. Settings are validated at startup. Changing offsets affects newly synchronized activities; existing pending rows retain their stored offsets.

`CalendarSyncProperties` binds `app.calendar.sync` and validates the Kafka topic, partition count, outbox poll interval, batch size, publish timeout, and retry delay. Its `CALENDAR_CHANGE_*` environment keys are mirrored in `.env.example`. `CalendarSyncConfiguration` creates the topic. The realtime service must use the same `CALENDAR_CHANGE_TOPIC` value.

`CalendarMailProperties` binds `app.calendar.mail`. Mailjet needs `MAILJET_API_KEY`, `MAILJET_API_SECRET_KEY`, and a verified `MAILJET_FROM_EMAIL`; `MAILJET_FROM_NAME` controls the display name. URL, timeout, relay poll interval, and batch size are configurable. The Mailjet client uses HTTPS and a bounded request timeout. Empty credentials allow startup but keep queued email pending until configured. Do not commit credentials to `.env.example`.
