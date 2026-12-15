# Journal persistence

`JournalTripRepository` stores the owner-scoped parent trips. `JournalDayRepository` stores day chapters linked by `trip_id`. Day reads join `journal_trips` on `owner_id`; callers never query a day without the owner. Rows are ordered by `occurred_at` and ID for a stable timeline. V45 adds the day table and its timeline index; V46 permits a day without a location while requiring a complete place name and coordinate pair if a location is included. Day cover file IDs are read before a trip delete so the service can remove private ImageKit files after the database transaction.

The day update joins its parent trip in the `UPDATE` statement and checks `owner_id`; it changes only day text, local time, and place fields. Cover changes use the separate `updateCover` operation so a failed media request does not roll back text edits.

The day delete also joins the parent trip and checks `owner_id` in its `DELETE` statement. The service reads the cover file ID before deleting so ImageKit cleanup can run after commit.

## Daily journal descriptions

`JournalDayRepository` stores each optional day description as a version 1 `jsonb` document in `journal_days.description`. Its create and update statements cast the validated JSON payload to `jsonb`. Plain descriptions from older API clients are wrapped into `{version:1,text,runs:[]}` before writing. Reads add the `WA_RICH_TEXT_V1:` prefix expected by the existing journal API response and frontend parser. Flyway V48 migrates stored legacy text and formatted descriptions into this representation; V47 is retained for databases that already applied it.

## Day media

Flyway V49 creates `journal_day_media`. `JournalDayMediaRepository` locks the owned day row for media insert/delete, enforcing the configured item cap under concurrent requests. `JournalDayRepository.fileIdsForDay` and `fileIdsForTrip` collect cover and story-media file IDs before cascading deletion so the service can clean ImageKit afterward. Reads of media always follow an owner-scoped day lookup.
