package services.applicationapi.calendar.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.calendar.model.PendingCalendarChange;

@Repository
public class JdbcCalendarChangeOutboxRepository implements CalendarChangeOutboxRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcCalendarChangeOutboxRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void append(UUID userId) {
        jdbc.update("""
                INSERT INTO calendar_change_outbox (id, user_id)
                VALUES (:id, :userId)
                """, Map.of("id", UUID.randomUUID(), "userId", userId));
    }

    @Override
    public List<PendingCalendarChange> lockPending(int limit) {
        return jdbc.query("""
                SELECT id, user_id, attempts
                FROM calendar_change_outbox
                WHERE published_at IS NULL AND next_attempt_at <= CURRENT_TIMESTAMP
                ORDER BY next_attempt_at, created_at, id
                LIMIT :limit
                FOR UPDATE SKIP LOCKED
                """, Map.of("limit", limit), (rs, row) -> new PendingCalendarChange(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getInt("attempts")
        ));
    }

    @Override
    public void markPublished(UUID id) {
        jdbc.update("""
                UPDATE calendar_change_outbox
                SET published_at = CURRENT_TIMESTAMP
                WHERE id = :id
                """, Map.of("id", id));
    }

    @Override
    public void defer(UUID id, Instant nextAttemptAt) {
        jdbc.update("""
                UPDATE calendar_change_outbox
                SET attempts = attempts + 1, next_attempt_at = :nextAttemptAt
                WHERE id = :id
                """, Map.of("id", id, "nextAttemptAt", Timestamp.from(nextAttemptAt)));
    }
}
