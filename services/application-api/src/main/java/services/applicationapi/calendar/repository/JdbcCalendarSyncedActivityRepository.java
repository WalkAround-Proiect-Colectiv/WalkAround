package services.applicationapi.calendar.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.calendar.model.CalendarSyncResult;
import services.applicationapi.calendar.model.CalendarSyncedActivity;
import services.applicationapi.calendar.model.CalendarSyncedActivityDraft;

@Repository
public class JdbcCalendarSyncedActivityRepository implements CalendarSyncedActivityRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcCalendarSyncedActivityRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public CalendarSyncResult upsert(CalendarSyncedActivityDraft draft) {
        var params = new MapSqlParameterSource()
                .addValue("id", UUID.randomUUID())
                .addValue("userId", draft.userId())
                .addValue("source", draft.source())
                .addValue("sourceActivityId", draft.sourceActivityId())
                .addValue("title", draft.title())
                .addValue("description", draft.description())
                .addValue("location", draft.location())
                .addValue("startsAt", Timestamp.from(draft.startsAt()))
                .addValue("endsAt", Timestamp.from(draft.endsAt()))
                .addValue("allDay", draft.allDay());

        List<CalendarSyncedActivity> changed = jdbc.query("""
                INSERT INTO calendar_synced_activities AS current
                    (id, user_id, source, source_activity_id, title, description, location,
                     starts_at, ends_at, all_day)
                VALUES (:id, :userId, :source, :sourceActivityId, :title, :description, :location,
                        :startsAt, :endsAt, :allDay)
                ON CONFLICT (user_id, source, source_activity_id) DO UPDATE
                SET title = EXCLUDED.title,
                    description = EXCLUDED.description,
                    location = EXCLUDED.location,
                    starts_at = EXCLUDED.starts_at,
                    ends_at = EXCLUDED.ends_at,
                    all_day = EXCLUDED.all_day,
                    updated_at = CURRENT_TIMESTAMP
                WHERE (current.title, current.description, current.location,
                       current.starts_at, current.ends_at, current.all_day)
                    IS DISTINCT FROM (EXCLUDED.title, EXCLUDED.description, EXCLUDED.location,
                                      EXCLUDED.starts_at, EXCLUDED.ends_at, EXCLUDED.all_day)
                RETURNING id, user_id, source, source_activity_id, title, description, location,
                          starts_at, ends_at, all_day, notify_in_app, notify_email
                """, params, rowMapper());

        if (!changed.isEmpty()) return new CalendarSyncResult(changed.getFirst(), true);

        CalendarSyncedActivity existing = jdbc.query("""
                SELECT id, user_id, source, source_activity_id, title, description, location,
                       starts_at, ends_at, all_day, notify_in_app, notify_email
                FROM calendar_synced_activities
                WHERE user_id = :userId AND source = :source AND source_activity_id = :sourceActivityId
                """, params, rowMapper()).getFirst();
        return new CalendarSyncResult(existing, false);
    }

    @Override
    public Optional<CalendarSyncedActivity> remove(UUID userId, String source, String sourceActivityId) {
        return jdbc.query("""
                DELETE FROM calendar_synced_activities
                WHERE user_id = :userId AND source = :source AND source_activity_id = :sourceActivityId
                RETURNING id, user_id, source, source_activity_id, title, description, location,
                          starts_at, ends_at, all_day, notify_in_app, notify_email
                """, Map.of("userId", userId, "source", source, "sourceActivityId", sourceActivityId), rowMapper())
                .stream().findFirst();
    }

    @Override
    public Optional<CalendarSyncedActivity> findByIdentity(UUID userId, String source, String sourceActivityId) {
        return jdbc.query("""
                SELECT id, user_id, source, source_activity_id, title, description, location,
                       starts_at, ends_at, all_day, notify_in_app, notify_email
                FROM calendar_synced_activities
                WHERE user_id = :userId AND source = :source AND source_activity_id = :sourceActivityId
                """, Map.of("userId", userId, "source", source, "sourceActivityId", sourceActivityId), rowMapper())
                .stream().findFirst();
    }

    @Override
    public List<CalendarSyncedActivity> findOverlapping(UUID userId, Instant from, Instant until) {
        return jdbc.query("""
                SELECT id, user_id, source, source_activity_id, title, description, location,
                       starts_at, ends_at, all_day, notify_in_app, notify_email
                FROM calendar_synced_activities
                WHERE user_id = :userId AND starts_at < :until AND ends_at > :from
                ORDER BY starts_at, id
                """, new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("from", Timestamp.from(from))
                .addValue("until", Timestamp.from(until)), rowMapper());
    }

    @Override
    public Optional<CalendarSyncedActivity> updateReminders(UUID userId, UUID id, boolean inApp, boolean email) {
        return jdbc.query("""
                UPDATE calendar_synced_activities
                SET notify_in_app = :inApp, notify_email = :email, updated_at = CURRENT_TIMESTAMP
                WHERE id = :id AND user_id = :userId
                RETURNING id, user_id, source, source_activity_id, title, description, location,
                          starts_at, ends_at, all_day, notify_in_app, notify_email
                """, Map.of("id", id, "userId", userId, "inApp", inApp, "email", email), rowMapper())
                .stream().findFirst();
    }

    private RowMapper<CalendarSyncedActivity> rowMapper() {
        return (rs, row) -> new CalendarSyncedActivity(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("source"),
                rs.getString("source_activity_id"),
                rs.getString("title"),
                rs.getString("description"),
                rs.getString("location"),
                rs.getTimestamp("starts_at").toInstant(),
                rs.getTimestamp("ends_at").toInstant(),
                rs.getBoolean("all_day"),
                rs.getBoolean("notify_in_app"),
                rs.getBoolean("notify_email")
        );
    }
}
