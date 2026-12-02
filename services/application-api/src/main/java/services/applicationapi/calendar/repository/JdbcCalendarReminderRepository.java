package services.applicationapi.calendar.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.calendar.model.CalendarReminderDraft;
import services.applicationapi.calendar.model.DueCalendarReminder;
import services.applicationapi.notifications.model.NotificationTarget;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class JdbcCalendarReminderRepository implements CalendarReminderRepository {

    private static final TypeReference<Map<String, String>> PARAMS_TYPE = new TypeReference<>() {};

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public JdbcCalendarReminderRepository(NamedParameterJdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public void removePending(UUID userId, String source, String sourceActivityId) {
        jdbc.update("""
                DELETE FROM calendar_reminder_schedules
                WHERE user_id = :userId AND source = :source AND source_activity_id = :sourceActivityId
                  AND processed_at IS NULL
                """, Map.of("userId", userId, "source", source, "sourceActivityId", sourceActivityId));
    }

    @Override
    public void insert(CalendarReminderDraft draft, long offsetSeconds, Instant dueAt, boolean inApp, boolean email) {
        var params = new MapSqlParameterSource()
                .addValue("id", UUID.randomUUID())
                .addValue("userId", draft.userId())
                .addValue("source", draft.source())
                .addValue("sourceActivityId", draft.sourceActivityId())
                .addValue("title", draft.title())
                .addValue("startsAt", Timestamp.from(draft.startsAt()))
                .addValue("targetKey", draft.target().key())
                .addValue("targetParams", mapper.writeValueAsString(draft.target().params()))
                .addValue("offsetSeconds", offsetSeconds)
                .addValue("dueAt", Timestamp.from(dueAt))
                .addValue("sendInApp", inApp)
                .addValue("sendEmail", email);

        jdbc.update("""
                INSERT INTO calendar_reminder_schedules
                    (id, user_id, source, source_activity_id, activity_title, starts_at,
                     target_key, target_params, offset_seconds, due_at, send_in_app, send_email)
                VALUES (:id, :userId, :source, :sourceActivityId, :title, :startsAt,
                        :targetKey, CAST(:targetParams AS jsonb), :offsetSeconds, :dueAt, :sendInApp, :sendEmail)
                ON CONFLICT (user_id, source, source_activity_id, starts_at, offset_seconds) DO NOTHING
                """, params);
    }

    @Override
    public List<DueCalendarReminder> lockDue(Instant now, int limit) {
        var params = new MapSqlParameterSource()
                .addValue("now", Timestamp.from(now))
                .addValue("limit", limit);

        return jdbc.query("""
                SELECT id, user_id, source, source_activity_id, activity_title, starts_at,
                       target_key, target_params, offset_seconds, send_in_app, send_email
                FROM calendar_reminder_schedules
                WHERE processed_at IS NULL AND due_at <= :now
                ORDER BY due_at, id
                LIMIT :limit
                FOR UPDATE SKIP LOCKED
                """, params, (rs, rowNumber) -> new DueCalendarReminder(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("source"),
                rs.getString("source_activity_id"),
                rs.getString("activity_title"),
                rs.getTimestamp("starts_at").toInstant(),
                rs.getLong("offset_seconds"),
                new NotificationTarget(rs.getString("target_key"),
                        mapper.readValue(rs.getString("target_params"), PARAMS_TYPE)),
                rs.getBoolean("send_in_app"),
                rs.getBoolean("send_email")
        ));
    }

    @Override
    public void markProcessed(UUID reminderId, Instant now, boolean delivered) {
        String sql = delivered ? """
                UPDATE calendar_reminder_schedules
                SET processed_at = :now, delivered_at = :now
                WHERE id = :id AND processed_at IS NULL
                """ : """
                UPDATE calendar_reminder_schedules
                SET processed_at = :now, delivered_at = NULL
                WHERE id = :id AND processed_at IS NULL
                """;

        jdbc.update(sql, new MapSqlParameterSource()
                .addValue("id", reminderId)
                .addValue("now", Timestamp.from(now)));
    }
}
