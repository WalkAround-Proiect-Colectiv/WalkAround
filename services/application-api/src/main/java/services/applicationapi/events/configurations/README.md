# Upcoming event settings

`EventsProperties` binds `app.events` for the event provider, cache, time zone and details. `EventsConfiguration` registers the HTTP clients with bounded timeouts and the event clock.

`EventCalendarProperties` binds `app.events.calendar.default-timed-duration` from `EVENTS_CALENDAR_DEFAULT_TIMED_DURATION`. It is used only when a saved timed event is synchronized to the calendar, because event snapshots contain a start instant but no end instant. It defaults to one hour and must be positive and no longer than one day. All-day event end times are calculated from the configured event time zone instead of this duration.
