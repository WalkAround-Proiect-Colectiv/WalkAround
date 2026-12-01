# Calendar views and activity details

`YearCalendar` renders 12 compact month grids with day colors based on activity count (0, 1, 2, 3, or 4+). Selecting a day changes to the day view. `MonthCalendar` shows up to two activity titles in each day box and a `+N more` count; its selected-day agenda lists every activity. `DayCalendar` shows all 24 hours, with activities in their starting hour and an all-day row when needed. A multi-day activity appears at midnight on each continued day.

`ActivityDetailsModal` displays source, title, time, location, and description from the generic `CalendarActivity` model. Its in-app and email switches call the screen's reminder callback. They are local preview controls until a future activity source persists preferences and schedules delivery.
