# Journal persistence

`JournalTripRepository` stores the owner-scoped parent trips. `JournalDayRepository` stores day chapters linked by `trip_id`. Day reads join `journal_trips` on `owner_id`; callers never query a day without the owner. Rows are ordered by `occurred_at` and ID for a stable timeline. V45 adds the day table and its timeline index; V46 permits a day without a location while requiring a complete place name and coordinate pair if a location is included. Day cover file IDs are read before a trip delete so the service can remove private ImageKit files after the database transaction.

`JournalNoteRepository` stores free-form trip notes linked by `trip_id`. Reads, updates, and deletes join `journal_trips` on `owner_id` so notes are never accessed without verifying parent ownership. Rows are ordered by `updated_at DESC, id DESC`, and Flyway V47 creates `journal_notes` with `ON DELETE CASCADE` when a parent trip is removed.
