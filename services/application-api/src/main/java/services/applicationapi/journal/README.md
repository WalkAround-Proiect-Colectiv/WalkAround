# Private Journal Trips

## Wish list cities

Flyway V55 adds `journal_wish_list_cities`, keyed by owner and a case-insensitive city/country pair. `GET /api/journal/wish-list/cities` lists the signed-in user's target cities; `POST` with `{ "city": "Paris", "countryCode": "FR" }` adds one and returns the existing row on a repeated request; `DELETE /api/journal/wish-list/cities/{id}` removes only an owned row. `JournalWishListService` validates input, resolves new cities through the existing GeoNames city location provider, and calls the owner-scoped repository. Country codes are validated against the European GeoNames result rather than the planner's smaller imported country catalog. Responses are not cached.

## Daily journal

Flyway V54 adds a `jsonb` tag array to each day, defaulting existing days to an empty array. Day create and edit accept optional `tags` and return them in each day response. The service normalizes tags to NFC and lowercase, limits entries to eight unique values of at most 24 characters each, and accepts letters, numbers, internal spaces, and hyphens. An omitted tag list on edit preserves the saved tags; an empty list clears them. Tags remain scoped to the owner-protected journal day.

Flyway V50 adds `journal_day_media` with a cascading day foreign key, media kind, private ImageKit file metadata, SHA-256 digest for idempotent retry checks, optional MP4 duration, and chronological ordering. V51 changes the description document to ordered text and media blocks; existing day media is appended after its text during migration. V52 adds voice recordings and their content type/byte metadata. `JournalDayMediaService` owns the upload/read/delete boundary. Every request authorizes the parent day through the owner-scoped journal trip; media IDs belong to one day and a retry with a different file returns 409. Image uploads reuse journal JPEG/PNG inspection, pixel limits, EXIF rotation, JPEG normalization, and private signed ImageKit URLs. MP4 uploads check MIME type, file size, parsed MP4 duration, and a separate configurable timeout. Voice uploads use the group chat's M4A/WebM signature and 2 MB/60 second validation pattern, with a client-supplied duration. The day response includes its media with signed URLs; clients can fetch a fresh URL before voice playback. Day and trip deletion collect file IDs before database cascade and remove private files after commit. Uploading media is a separate step after day creation, so a failed upload leaves the saved story available for retry.

Day descriptions accept plain text and version 1 formatted documents for older API clients. New clients send `WA_RICH_TEXT_V2:` with ordered text/media blocks. The backend validates text and per-block formatting ranges, media UUIDs and uniqueness, total limits, and rejects references to media owned by another day. Malformed formatting returns a client-friendly 400. V48 widened the old column, V49 converted it to `jsonb`, and V51 migrates version 1 documents and existing attachments to version 2 blocks. The repository converts legacy request formats to version 2 and restores the version 2 prefix in API responses. Blank descriptions stay null. The frontend renders text and associated media only, never HTML or external URLs from the document.

A description document is shaped like `{"version":2,"blocks":[{"type":"text","text":"Morning ","runs":[]},{"type":"media","mediaId":"<UUID>"},{"type":"text","text":" by the lake","runs":[]}]}`. Text formatting ranges are local to each text block. The media block carries only an ID; the separate owner-scoped day media response supplies signed URLs. The client can save a media block before its upload finishes and retry the upload with the same media ID.

Headings and lists use a `block` mark (`h1`, `h2`, `h3`, `bullet`, or `number`) on each line's text runs. The API validates the value and keeps the existing V2 JSON format; no migration is required. Clients render list markers and heading sizes from the mark, so older descriptions without it remain unchanged.

Flyway V45 creates `journal_days` beneath `journal_trips` with a cascading trip foreign key, local `occurred_at` timestamp, required title, optional description, private ImageKit cover metadata, and a request fingerprint. V46 makes the place fields optional as a complete group. The `(trip_id, occurred_at, id)` index supports chronological reads.

`JournalDayController` exposes owner-scoped `GET` and `POST /api/journal/trips/{tripId}/days`, `POST /api/journal/trips/{tripId}/days/{dayId}/cover-image`, and `GET /api/journal/trips/{tripId}/locations?q=...`. `JournalDayService` is the service boundary. The owner comes only from the JWT, and queries join the parent trip before exposing a day. Only the title is user-required: omitted date/time defaults to noon on the trip's first day, and any supplied date must fall within the trip. Place name and both coordinates must be supplied together, or all place fields must be omitted. The service validates coordinates and text, locks the owner for idempotent creation, and compares a request fingerprint on retries. Its cover upload reuses the journal's JPEG/PNG inspection, pixel and size limits, metadata-stripping JPEG conversion, private ImageKit folder, and signed URLs. A trip delete removes day cover files after its database transaction, and changing trip dates cannot strand an existing day outside the range.

`JournalLocationSearch` searches granular places in the selected trip country using the existing configured Photon and Nominatim HTTP clients. Photon is attempted first; Nominatim is attempted only on failure and honors the existing fallback-provider setting. Nominatim receives the trip's `countrycodes` filter; a conflicting response country is rejected, while a place without an address country code is kept. Both providers use the configured place-search result count. The map's Romania-only endpoint and providers are unchanged. A successful empty result does not trigger fallback; an empty Nominatim result is returned as an empty search, not an upstream error. Nominatim may need a full place name for a match. Its fallback calls are spaced by at least 1.1 seconds. HTTP status and error class are logged; upstream bodies stay out of client responses.

The API response uses local date/time without UTC conversion so the date selected for a trip day remains the date shown in its timeline. Cover upload is separate from creation: a failed upload leaves the saved day intact and can be retried with the same day ID.

Day editing uses owner-scoped `PUT /api/journal/trips/{tripId}/days/{dayId}`. It replaces title, description, date/time, and optional place data without changing the cover or creation fingerprint. Omitting `occurredAt` retains the saved time; omitting the optional place fields clears the place. `DELETE /api/journal/trips/{tripId}/days/{dayId}/cover-image` removes the private cover after clearing its database reference. Existing cover upload replaces a cover and removes the previous file. No migration is needed for editing.

`DELETE /api/journal/trips/{tripId}/days/{dayId}` removes one owner-scoped day and returns 204. The service obtains the cover file ID before deleting the row, commits the database deletion, then removes the private ImageKit file. Other users' or missing day IDs return 404. No migration is needed.

Journal trips belong to one user and are stored independently from saved planning presets. Flyway V33 adds `journal_trips` with an owner foreign key, required title/description/location, date-only duration, an optional personal source-plan reference, timestamps, and a creation-request fingerprint, and V43 adds optional cover_image_file_id and cover_image_file_path columns for private cover images. V32 is reserved for the group-chat location migration already on main. Deleting a source plan clears only the reference; deleting a journal trip does not delete or change its source. Flyway V53 enables PostgreSQL's `pg_trgm` extension and adds GIN trigram indexes on `title` and `destination_city` to support similarity-ranked trip search.

## Trip notes

Flyway V47 (`V47__create_journal_notes.sql`) creates `journal_notes` beneath `journal_trips` with a cascading trip foreign key, optional `title` (up to 120 characters) and `content` (up to 10,000 characters) requiring at least one non-blank field, `created_at` and `updated_at` timestamps, and a request fingerprint. The `(trip_id, updated_at DESC, id DESC)` index supports most-recently-updated reads.

`JournalNoteController` exposes owner-scoped `GET` and `POST /api/journal/trips/{tripId}/notes`, plus `GET`, `PUT`, and `DELETE /api/journal/trips/{tripId}/notes/{noteId}` with `Cache-Control: no-store`. `JournalNoteService` is the service boundary and `JournalNoteRepository` handles persistence. The owner comes only from the JWT, and queries join `journal_trips` on `owner_id` before reading, updating, or deleting a note. At least a title or note body must be non-blank, and control characters outside tabs and line breaks are rejected. Creation locks the owner row and compares a SHA-256 request fingerprint when a `requestId` UUID is supplied, returning the existing note on an identical retry or `409 Conflict` if the UUID was already used with different content. Deleting a trip cascades to its notes automatically.

## Rules And Reuse

- Name and description are required; limits are 120 and 2000 characters, with the planner's text/control-character policy.
- Country codes must exist in the same local catalog used by the planner. Its current importer loads EU members only.
- Manual and changed destinations reuse `CityNameNormalizer` and `DestinationCityValidator`. An unchanged destination from an authorized saved plan or journal trip is already validated and does not make another provider request.
- Creation and updates accept past dates. End must be on or after start; same-day trips are valid. Dates are `LocalDate`, not elapsed hours or UTC timestamps.
- Import accepts only a source returned by the existing owner-authorized personal-plan lookup. Shared/group plans cannot be imported.
- The saved-plan lookup returns a complete detached response, including its accommodation filter collections, before the journal service reads the source dates and destination. The journal import itself copies only the selected source fields.
- The user explicitly chooses `startMode: PLANNED | CUSTOM` and `keepNights: true | false`. PLANNED enforces the saved departure dates; CUSTOM allows any valid start, including a past date for an expired plan.
- Keeping nights computes start plus saved nights server-side. Otherwise `endDate` is mandatory. Name, description, and destination may differ from the source; blank source descriptions do not waive the journal's required description.
- Imports copy values and have no live synchronization with the source. Editing uses normal dates and cannot replace the original source-plan reference.
- Optional `query` filters on the list endpoint are trimmed, capped at 120 valid characters (rejecting ISO control characters with `400`), and matched against `title`, `destination_city`, and `title || ' ' || destination_city` via escaped `ILIKE` substring matching combined with `pg_trgm` `word_similarity` (`>= 0.35` for terms of at least 3 characters). Substring matches rank first, followed by highest trigram similarity and creation order.

## Cover Image

- Each trip supports one optional cover image stored privately in ImageKit under `/walkaround/journal-trips/<ownerId>/<tripId>/<imageId>.jpg` using the shared `IMAGEKIT_*` account (overridable via `JOURNAL_IMAGEKIT_*`).
- Uploads accept JPEG or PNG files up to 5 MB (`JOURNAL_COVER_IMAGE_MAX_BYTES`), validate the actual image bytes and pixel count, rotate upright using EXIF orientation, resize to at most 1600 px on the longest side, and re-encode as JPEG without metadata.
- Trip reads return time-limited signed `coverImageUrl` and `coverThumbnailUrl` values (`tr:w-640,c-at_max`) expiring after `JOURNAL_IMAGEKIT_SIGNED_URL_TTL` (default `PT1H`).
- Replacing or deleting a cover image, or deleting the trip itself, removes the previous ImageKit file.

## API

Every endpoint requires a Bearer access JWT. Reads use `Cache-Control: no-store`; the owner is never accepted from a request body. Unknown and other users' trip IDs return 404.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/journal/trips/settings` | `{today,timeZone}` for consistent date controls; UTC |
| GET | `/api/journal/trips?page=0&query=...` | Owner-only `{items,nextPage}`, 20 items per page, optionally filtered and relevance-ranked by title or destination city |
| GET | `/api/journal/trips/{id}` | Private detail |
| POST | `/api/journal/trips` | Manual creation or personal-plan import |
| PUT | `/api/journal/trips/{id}` | Owner-only full-field edit |
| DELETE | `/api/journal/trips/{id}` | Owner-only deletion |
| GET | `/api/trip-plans?page=0` | Owner-only personal plan picker; group plans excluded |
| POST | `/api/journal/trips/{id}/cover-image` | Owner-only multipart upload (`file`, JPEG/PNG up to 5 MB) |
| DELETE | `/api/journal/trips/{id}/cover-image` | Owner-only cover image removal |

POST body:

```json
{
  "requestId": "11111111-1111-4111-8111-111111111111",
  "title": "Weekend in Cluj",
  "description": "Explore the city with friends.",
  "destinationCity": "Cluj-Napoca",
  "countryCode": "RO",
  "startDate": "2030-06-01",
  "endDate": "2030-06-01",
  "sourcePlanId": null,
  "startMode": null,
  "keepNights": null
}
```

For import, set `sourcePlanId`, `startMode`, and `keepNights`. If keeping nights, `endDate` may be null because the source determines it. PUT uses the route trip ID as `requestId`, with import-only fields null; it retains existing provenance independently.

The request UUID is also the new trip's ID. A transaction-level user-row lock serializes creates, and a SHA-256 fingerprint of the structured request distinguishes an identical retry from conflicting reuse (409). Repeat imports with new UUIDs are allowed. A network retry of an already saved request returns the current resource without re-importing its source. No creation retry updates an existing trip.

## Verification

Use Java 25 and the module wrapper: `./mvnw '-Dtest=Journal*Test' test` (Windows: `mvnw.cmd`). Unit tests cover date boundaries/leap days, private ownership, mandatory fields, catalog validation, import confirmation and duplicate submissions. HTTP security tests use the production security chain. `JournalFlowIntegrationTest` boots the API, applies all migrations through V53 to disposable PostgreSQL, signs test JWTs, and exercises CRUD, search, personal-only plan listing/import, expired windows, computed dates, repeat imports, source deletion, and unauthorized access. The existing external destination and image-storage boundaries are mocked, not the database.

Database tests require Docker and default to `postgres:18`. A cached compatible image can be selected with `-Djournal.test-image=postgis/postgis:17-3.5`. Skips caused by missing Docker must not be reported as passed database verification. No extra production service or scheduler is added.
# Visited cities atlas

`GET /api/journal/trips/visited-cities` returns every destination city from the signed-in owner's journal trips plus journal day places with a selected name and coordinates. A destination row has a null `dayId`, `latitude`, and `longitude`; clients resolve its position through the existing city search API, matching city and country. A day row carries its saved coordinates. Each row includes the trip ID, country code, and a signed trip or day cover thumbnail when present. The query scopes both branches through `journal_trips.owner_id`; the response is not cached.

