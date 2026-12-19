# Journal services

`JournalWishListService` is the owner-scoped boundary for wish list city reads, adds, and removals. `JournalWishListServiceImpl` validates city input, normalizes country codes, returns an existing city on a repeated add, resolves new city coordinates through the existing GeoNames provider, and maps invalid or unavailable lookups to API errors. The controller handles only HTTP responses and JWT owner extraction.

`JournalTripService` manages private trip records, validates destinations with the planner's city validator, and owns trip cover lifecycle. `JournalDayService` manages chronological day records under a trip. It verifies ownership through the parent, validates the selected local date/time and place coordinates, and makes create retries idempotent through the request UUID and fingerprint. Day cover uploads reuse `JournalCoverImageProcessor` and `JournalCoverImageStorage`; they are private ImageKit files with signed read URLs. Trip deletion also cleans up day covers.

Trip edits and deletions resolve the owner-scoped trip before acquiring the owner lock, so missing and other users' IDs return 404. They re-read after locking before changing data, keeping day creation and trip date edits serialized.

`JournalLocationSearch` is the granular place-search boundary for day creation and editing. It uses the trip country with the configured Photon client and falls back to the configured Nominatim client on upstream failure. A successful empty Nominatim result remains an empty search; public Nominatim may need a complete place name. Map searches remain restricted to Romania. The fallback respects its provider toggle and request spacing. Keep upstream response bodies out of API errors.

Day edits verify the owner-scoped day, lock the owner, and re-read before updating to serialize them with trip date edits. The update validates the same title, date range, and optional place shape as creation. Cover deletion clears the database reference in a transaction, then removes the private ImageKit file. Cover replacement uses the existing upload path.

Day deletion follows the same owner check and lock. It deletes the row inside a transaction, then removes its private cover and story media after commit. A failed ImageKit cleanup is logged by the storage adapter and does not restore a deleted day.

## Story media

`JournalDayMediaService` uploads, lists, refreshes, and deletes media owned by a journal day. It uses `JournalDayMediaStorage` for private ImageKit files, `JournalDayVideoValidator` for MP4 inspection, and `JournalDayVoiceValidator` for bounded M4A/WebM voice uploads. The voice validator checks file signatures, bytes, and the supplied 1–60 second duration; as with group chat, it does not independently decode audio duration. JPEG/PNG images reuse the journal cover processor and its configured limits. Uploading happens after the day exists; retry IDs and SHA-256 digests prevent duplicate media rows for the same request. The service deletes an uploaded file if the database insert fails, and deletes removed files after the database transaction. Video/voice limits, item count, and upload timeout are configured under `app.journal.day-media`. If a media size limit is raised, also raise the global Spring multipart file/request limits above it.

`JournalDayServiceImpl` validates version 2 story blocks before create/update: text is limited across blocks, each text block has valid formatting ranges, media IDs are unique UUIDs, and an existing media ID must belong to that same day. New media IDs may appear before the separate upload completes; only owned media rows are returned with signed URLs. Older plain and version 1 requests are converted into version 2 storage by the repository.

Day tags are optional. `JournalDayServiceImpl` normalizes them to NFC and lowercase and rejects duplicates, invalid characters, values longer than 24 characters, and more than eight tags with client-friendly 400 responses. Omitted tags on an update preserve the current list; an explicit empty list removes all tags.

Text-run marks may include `block` with `h1`, `h2`, `h3`, `bullet`, or `number`. `JournalDayServiceImpl` validates those values before storage. The frontend applies block marks to whole lines and renders headings and list markers; the persisted V2 document and database schema are unchanged.

`JournalNoteService` manages free-form notes attached to a trip. It verifies trip ownership through `JournalTripRepository`, validates text lengths and control characters while requiring at least a non-blank title or body, locks the owner row for serialized writes, and makes create retries idempotent through the request UUID and SHA-256 fingerprint.
