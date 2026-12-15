# Journal media settings

`JournalConfiguration` registers journal cover, ImageKit, and day-media properties. Story images reuse the cover-image JPEG/PNG limits and private ImageKit credentials. `app.journal.day-media` controls maximum MP4 bytes and duration, voice bytes and duration, items per day, and the ImageKit upload timeout. The application YAML reads the matching `JOURNAL_DAY_*` keys in the local `.env` and `.env.example`. The global Spring multipart file/request limits must remain above the configured media size limits.
