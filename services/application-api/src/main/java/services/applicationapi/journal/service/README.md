# Journal services

`JournalTripService` manages private trip records, validates destinations with the planner's city validator, and owns trip cover lifecycle. `JournalDayService` manages chronological day records under a trip. It verifies ownership through the parent, validates the selected local date/time and place coordinates, and makes create retries idempotent through the request UUID and fingerprint. Day cover uploads reuse `JournalCoverImageProcessor` and `JournalCoverImageStorage`; they are private ImageKit files with signed read URLs. Trip deletion also cleans up day covers.

Trip edits and deletions resolve the owner-scoped trip before acquiring the owner lock, so missing and other users' IDs return 404. They re-read after locking before changing data, keeping day creation and trip date edits serialized.

`JournalLocationSearch` is the granular place-search boundary for day creation. It uses the trip country with the configured Photon client and falls back to the configured Nominatim client on upstream failure. A successful empty Nominatim result remains an empty search; public Nominatim may need a complete place name. Map searches remain restricted to Romania. The fallback respects its provider toggle and request spacing. Keep upstream response bodies out of API errors.

`JournalNoteService` manages free-form notes attached to a trip. It verifies trip ownership through `JournalTripRepository`, validates text lengths and control characters while requiring at least a non-blank title or body, locks the owner row for serialized writes, and makes create retries idempotent through the request UUID and SHA-256 fingerprint.
