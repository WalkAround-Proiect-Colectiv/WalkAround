# Journal HTTP API

`JournalTripController` exposes private trip CRUD and trip cover upload. `JournalDayController` exposes chronological day reads and creation, day cover upload, and trip-country-scoped location suggestions under `/api/journal/trips/{tripId}`. `JournalNoteController` exposes private free-form note CRUD under `/api/journal/trips/{tripId}/notes`. All three derive the owner UUID from the authenticated JWT; no owner ID is accepted from a request. `JournalExceptionHandler` maps validation and malformed requests to client-friendly `ProblemDetail` responses and hides unexpected upstream details.
A day can be created with `POST /api/journal/trips/{tripId}/days`:

```json
{
  "requestId": "11111111-1111-4111-8111-111111111111",
  "title": "An afternoon by the river",
  "description": "We found a quiet path after lunch.",
  "occurredAt": "2030-06-01T14:30:00",
  "locationName": "Riverside Park",
  "locationDetail": "Cluj-Napoca, Romania",
  "latitude": 46.7704,
  "longitude": 23.5925
}
```

Only `title` is required in the JSON body. The frontend sends an optional stable `requestId` to deduplicate retries; callers omitting it get a generated ID and cannot deduplicate an ambiguous network retry. If `occurredAt` is omitted, the API uses noon on the trip's first day; a supplied value is the trip's local wall time and must fall within its date range. Location fields may all be omitted. If a location name is supplied, both coordinates are required. Granular place suggestions come from `GET /api/journal/trips/{tripId}/locations?q=...`; failed Photon requests use Nominatim, which may need a full place name. A JPEG/PNG cover is uploaded separately as multipart `file` to `/api/journal/trips/{tripId}/days/{dayId}/cover-image`.

A trip note can be created with `POST /api/journal/trips/{tripId}/notes` (and read, updated, or deleted via `GET`, `PUT`, and `DELETE /api/journal/trips/{tripId}/notes/{noteId}`):

```json
{
  "requestId": "11111111-1111-4111-8111-111111111111",
  "title": "Flight & check-in reminders",
  "content": "Bring passport copy and confirm late check-in before 18:00."
}
```
Both title (up to 120 characters) and content (up to 10,000 characters) are individually optional, provided at least one is non-blank. requestId is an optional client UUID used to deduplicate creation retries; PUT requires requestId to match the route {noteId} when supplied.