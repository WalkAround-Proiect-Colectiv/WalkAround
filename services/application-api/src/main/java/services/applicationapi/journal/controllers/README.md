# Journal HTTP API

`JournalWishListController` owns `GET`, `POST`, and `DELETE /api/journal/wish-list/cities`. It reads the owner from the JWT and delegates validation, city lookup, persistence, and removal to `JournalWishListService`. Repeating an add returns the saved row. A remove requires the row ID and returns 404 for an unknown or other user's ID.

Daily story media uses `POST /api/journal/trips/{tripId}/days/{dayId}/media` with multipart `mediaId`, `kind` (`IMAGE`, `VIDEO`, or `VOICE`), and `file`. Voice uploads also require `durationSeconds`. The day must already exist and belong to the authenticated user. The response includes a private signed URL; `GET /days/{dayId}/media/{mediaId}` refreshes it for playback, and `DELETE /days/{dayId}/media/{mediaId}` removes the file. Upload retries reuse `mediaId` and must contain the same normalized image or original video/voice bytes. File limits and errors are reported without exposing ImageKit responses.

Day create/update accepts a `WA_RICH_TEXT_V2:` description string containing ordered text and media blocks. A media block holds a `mediaId` only; no URL can be supplied through the document. New media blocks may precede the separate upload, while an existing ID must belong to this day. The day response returns its actual owned media list with signed URLs. Older plain and version 1 descriptions remain accepted and are converted to version 2 storage.

Day create/update also accepts an optional `tags` string array, for example `["food", "adventure"]`; day reads return the normalized tags. At most eight unique tags of up to 24 characters are allowed. On update, omitting `tags` retains the current list and `[]` clears it.

`JournalTripController` exposes private trip CRUD and trip cover upload. `JournalDayController` exposes chronological day reads and creation, day cover upload, and trip-country-scoped location suggestions under `/api/journal/trips/{tripId}`. Both derive the owner UUID from the authenticated JWT; no owner ID is accepted from a request. `JournalExceptionHandler` maps validation and malformed requests to client-friendly `ProblemDetail` responses and hides unexpected upstream details.

`PUT /api/journal/trips/{tripId}/days/{dayId}` edits a saved day. Its JSON body uses the create fields; `requestId` may be omitted or must match the path day ID. A missing `occurredAt` retains the current time, while missing place fields clear the optional location. Cover upload replaces the existing image. `DELETE /api/journal/trips/{tripId}/days/{dayId}/cover-image` removes it. Unknown or other users' day IDs return 404.

`DELETE /api/journal/trips/{tripId}/days/{dayId}` deletes an owned day and returns 204 with no body. A missing day or another user's day returns 404. The frontend asks for confirmation before calling it.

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
  "longitude": 23.5925,
  "tags": ["nature", "adventure"]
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
