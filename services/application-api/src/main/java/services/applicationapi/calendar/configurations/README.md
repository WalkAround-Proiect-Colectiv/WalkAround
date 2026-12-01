# Calendar reminder settings

`CalendarReminderProperties` binds `app.calendar.reminders` from `application.yaml`. The offset list defaults to one hour and one day; poll interval defaults to one minute and batch size to 50. The matching environment keys are `CALENDAR_REMINDER_OFFSETS`, `CALENDAR_REMINDER_POLL_INTERVAL`, and `CALENDAR_REMINDER_BATCH_SIZE`. Settings are validated at startup. Changing offsets affects newly synchronized activities; existing pending rows retain their stored offsets.
