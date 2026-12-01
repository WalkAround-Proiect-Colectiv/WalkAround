# Calendar page

`CalendarScreen` owns the focused date, year/month/day selection, activity creation and details modals, visible-period loading, and reminder switch state. It fetches authenticated personal activities for the visible period and adds newly created activities to the view. It also accepts a typed `activities` array and optional `onReminderChange` callback so future sources can supply their own activities without modifying the view components. A user can opt into local preview examples; the page labels them as examples rather than personal schedule data.
