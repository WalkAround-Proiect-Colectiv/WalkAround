# Calendar API client

`activities.ts` uses the shared authenticated request helper for `GET /api/calendar/activities?from=&until=`, `POST /api/calendar/activities`, and `PUT /api/calendar/activities/{id}/reminders`. The list query uses an exclusive `until` instant and fetches only the visible year, month, or day. The create request sends local user-selected times as ISO UTC instants. The UI never stores or sends an access token directly. Successful create and reminder responses contain the same generic `CalendarActivity` shape used by the views.
