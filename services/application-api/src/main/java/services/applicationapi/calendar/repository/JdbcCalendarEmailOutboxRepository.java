package services.applicationapi.calendar.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.calendar.model.DueCalendarReminder;
import services.applicationapi.calendar.model.PendingCalendarEmail;

@Repository
public class JdbcCalendarEmailOutboxRepository implements CalendarEmailOutboxRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcCalendarEmailOutboxRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void enqueue(DueCalendarReminder reminder) {
        jdbc.update("""
                INSERT INTO calendar_email_outbox
                    (id, reminder_id, user_id, activity_title, starts_at, offset_seconds)
                VALUES (:id, :reminderId, :userId, :title, :startsAt, :offsetSeconds)
                ON CONFLICT (reminder_id) DO NOTHING
                """, new MapSqlParameterSource()
                .addValue("id", UUID.randomUUID())
                .addValue("reminderId", reminder.id())
                .addValue("userId", reminder.userId())
                .addValue("title", reminder.title())
                .addValue("startsAt", Timestamp.from(reminder.startsAt()))
                .addValue("offsetSeconds", reminder.offsetSeconds()));
    }

    @Override
    public void synchronizePending(UUID userId, String source, String sourceActivityId,
            Instant startsAt, String title, boolean emailEnabled, Instant now) {
        var params = new MapSqlParameterSource()
                .addValue("now", Timestamp.from(now))
                .addValue("userId", userId)
                .addValue("source", source)
                .addValue("sourceActivityId", sourceActivityId)
                .addValue("startsAt", Timestamp.from(startsAt))
                .addValue("title", title)
                .addValue("emailEnabled", emailEnabled);
        jdbc.update("""
                UPDATE calendar_email_outbox outgoing
                SET failed_at = :now
                FROM calendar_reminder_schedules schedules
                WHERE outgoing.reminder_id = schedules.id
                  AND schedules.user_id = :userId
                  AND schedules.source = :source
                  AND schedules.source_activity_id = :sourceActivityId
                  AND (NOT :emailEnabled OR schedules.starts_at <> :startsAt)
                  AND outgoing.sent_at IS NULL AND outgoing.failed_at IS NULL
                """, params);
        if (emailEnabled) {
            jdbc.update("""
                    UPDATE calendar_email_outbox outgoing
                    SET activity_title = :title
                    FROM calendar_reminder_schedules schedules
                    WHERE outgoing.reminder_id = schedules.id
                      AND schedules.user_id = :userId
                      AND schedules.source = :source
                      AND schedules.source_activity_id = :sourceActivityId
                      AND schedules.starts_at = :startsAt
                      AND outgoing.sent_at IS NULL AND outgoing.failed_at IS NULL
                    """, params);
        }
    }

    @Override
    public List<PendingCalendarEmail> lockDue(Instant now, int limit) {
        return jdbc.query("""
                SELECT outgoing.id, outgoing.user_id, outgoing.activity_title, outgoing.starts_at,
                       outgoing.offset_seconds, outgoing.attempts,
                       (SELECT identity.email FROM user_identities identity
                        WHERE identity.user_id = outgoing.user_id AND identity.email_verified = TRUE
                        ORDER BY identity.created_at LIMIT 1) AS recipient_email
                FROM calendar_email_outbox outgoing
                WHERE outgoing.sent_at IS NULL AND outgoing.failed_at IS NULL
                  AND outgoing.next_attempt_at <= :now
                ORDER BY outgoing.next_attempt_at, outgoing.id
                LIMIT :limit
                FOR UPDATE OF outgoing SKIP LOCKED
                """, new MapSqlParameterSource()
                .addValue("now", Timestamp.from(now))
                .addValue("limit", limit), (rs, row) -> new PendingCalendarEmail(
                        rs.getObject("id", UUID.class),
                        rs.getObject("user_id", UUID.class),
                        rs.getString("activity_title"),
                        rs.getTimestamp("starts_at").toInstant(),
                        rs.getLong("offset_seconds"),
                        rs.getInt("attempts"),
                        rs.getString("recipient_email")));
    }

    @Override
    public void markSent(UUID id, Instant now) {
        jdbc.update("UPDATE calendar_email_outbox SET sent_at = :now WHERE id = :id",
                new MapSqlParameterSource().addValue("id", id).addValue("now", Timestamp.from(now)));
    }

    @Override
    public void retry(UUID id, Instant nextAttemptAt) {
        jdbc.update("""
                UPDATE calendar_email_outbox
                SET attempts = attempts + 1, next_attempt_at = :nextAttemptAt
                WHERE id = :id
                """, new MapSqlParameterSource()
                .addValue("id", id)
                .addValue("nextAttemptAt", Timestamp.from(nextAttemptAt)));
    }

    @Override
    public void fail(UUID id, Instant now) {
        jdbc.update("UPDATE calendar_email_outbox SET failed_at = :now WHERE id = :id",
                new MapSqlParameterSource().addValue("id", id).addValue("now", Timestamp.from(now)));
    }
}
