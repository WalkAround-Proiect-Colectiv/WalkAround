# Notification inbox storage

`JdbcNotificationInboxRepository` implements inbox reads and writes with `NamedParameterJdbcTemplate`. List, single-item lookup, unread count, read, and delete are scoped by `recipient_user_id`; single-item lookup excludes soft-deleted rows. Insert and outbox insert share one transaction, and the unique recipient/source/event ID key prevents duplicates. The outbox relay locks due signals for Kafka publishing. See the parent README for migrations and delivery behavior.
