# Calendar activity storage

`CalendarActivityRepository` is implemented with `NamedParameterJdbcTemplate` by `JdbcCalendarActivityRepository`. Every query includes `user_id`. Listing uses overlap conditions (`starts_at < until AND ends_at > from`) and chronological ordering. Reminder updates use `UPDATE ... RETURNING` so the result is the saved row. Flyway V28 owns the table and owner/start index.
