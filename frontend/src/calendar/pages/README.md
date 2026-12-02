# Calendar page

`CalendarScreen` owns the focused date, year/month/day selection, activity creation and details modals, visible-period loading, and reminder switch state. It fetches authenticated manual and synced activities for the visible period and adds newly created manual activities to the view. A `CALENDAR_CHANGED` WebSocket event, reconnect, or app return to the foreground triggers a fresh visible-period request, so changes from other devices or feature services appear while the page is open. It also accepts a typed `activities` array and optional `onReminderChange` callback for client-supplied sources.

Tapping a date in year or month view focuses that date and switches to the day timeline; it never opens creation. The prominent Add activity action opens the form for the focused date. Tapping an hour in day view keeps the existing hour-specific form, and tapping an activity opens its details.
