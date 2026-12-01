# Calendar page

`CalendarScreen` owns the focused date, year/month/day selection, selected activity modal, and temporary reminder switch state. It accepts a typed `activities` array and optional `onReminderChange` callback; this lets future features supply activities without modifying the view components. The default route passes no activities. A user can opt into local preview examples to inspect the UI, and the page labels them as examples rather than personal schedule data.
