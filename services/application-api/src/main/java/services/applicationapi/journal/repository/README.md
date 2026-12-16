# Journal persistence

`JournalWishListRepository` stores the private wish list separately from trips and days. Flyway V55 creates a unique owner/country/case-insensitive-city index and an owner-created-order index. Add is idempotent and delete includes `owner_id` in its predicate.

`JournalTripRepository` stores the owner-scoped parent trips. `JournalDayRepository` stores day chapters linked by `trip_id`. Day reads join `journal_trips` on `owner_id`; callers never query a day without the owner. Rows are ordered by `occurred_at` and ID for a stable timeline. V45 adds the day table and its timeline index; V46 permits a day without a location while requiring a complete place name and coordinate pair if a location is included. Day cover file IDs are read before a trip delete so the service can remove private ImageKit files after the database transaction.

Flyway V54 adds `journal_days.tags` as a non-null `jsonb` array with an empty-array default for existing days. The repository writes the service-validated array on create and update and reads it back as a string list for day responses. Tags are part of the day row and are removed with it.

The day update joins its parent trip in the `UPDATE` statement and checks `owner_id`; it changes only day text, local time, and place fields. Cover changes use the separate `updateCover` operation so a failed media request does not roll back text edits.

The day delete also joins the parent trip and checks `owner_id` in its `DELETE` statement. The service reads the cover file ID before deleting so ImageKit cleanup can run after commit.

## Daily journal descriptions

`JournalDayRepository` stores each optional day description as a version 2 `jsonb` document in `journal_days.description`. Its create and update statements cast validated JSON to `jsonb`. Plain and version 1 requests are converted into one version 2 text block. Reads add the `WA_RICH_TEXT_V2:` prefix expected by the frontend parser. Flyway V51 converts stored version 1 documents and appends already attached media as blocks; V48 and V49 prepare the description column. V47 belongs to journal notes from main. A media block contains only a media UUID; the service uses a repository lookup to reject IDs belonging to another day. Responses supply signed URLs only from the owner's actual day media rows.

## Day media

Flyway V50 creates `journal_day_media`; V52 adds `VOICE` and stores content type and byte count. Existing image/video rows remain valid with null metadata. `JournalDayMediaRepository` locks the owned day row for media insert/delete, enforcing the configured item cap under concurrent requests. `JournalDayRepository.fileIdsForDay` and `fileIdsForTrip` collect cover and story-media file IDs before cascading deletion so the service can clean ImageKit afterward. Reads of media always follow an owner-scoped day lookup.

`JournalNoteRepository` stores free-form trip notes linked by `trip_id`. Reads, updates, and deletes join `journal_trips` on `owner_id` so notes are never accessed without verifying parent ownership. Rows are ordered by `updated_at DESC, id DESC`, and Flyway V47 creates `journal_notes` with `ON DELETE CASCADE` when a parent trip is removed.
