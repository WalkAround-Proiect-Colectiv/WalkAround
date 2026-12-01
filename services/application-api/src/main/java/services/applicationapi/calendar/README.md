# Personal calendar activities

This feature stores manual calendar activities per authenticated user. Flyway V28 creates `calendar_activities` with a foreign key to `users`, title, optional description, UTC instants, saved in-app/email reminder preferences, and owner/start indexes. Notification delivery is not implemented here.

`GET /api/calendar/activities?from=<ISO instant>&until=<ISO instant>` lists activities that overlap the half-open visible range `[from, until)`, up to about one year. `POST /api/calendar/activities` creates a manual activity and returns HTTP 201. `PUT /api/calendar/activities/{id}/reminders` saves both notification channel preferences for the owner. All endpoints use the existing JWT and every repository operation is scoped by its subject user ID. Malformed input returns a client-safe problem response; unexpected failures are logged without exposing internals.

The API returns `source: "Personal"` with the same activity fields used by the frontend's generic calendar model. Future event, reservation, or trip synchronizers can provide additional activities to the calendar without changing manual activity storage. They should use stable IDs and ISO instants, and keep the interval end exclusive.
