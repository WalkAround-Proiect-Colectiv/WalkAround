package services.applicationapi.calendar.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.calendar.model.CalendarActivity;

@Repository
public class JdbcCalendarActivityRepository implements CalendarActivityRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcCalendarActivityRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public CalendarActivity insert(CalendarActivity activity) {
        var params = new MapSqlParameterSource()
                .addValue("id", activity.id())
                .addValue("userId", activity.userId())
                .addValue("title", activity.title())
                .addValue("description", activity.description())
                .addValue("startsAt", Timestamp.from(activity.startsAt()))
                .addValue("endsAt", Timestamp.from(activity.endsAt()))
                .addValue("inApp", activity.notifyInApp())
                .addValue("email", activity.notifyEmail());

        jdbc.update("""
                INSERT INTO calendar_activities
                    (id, user_id, title, description, starts_at, ends_at, notify_in_app, notify_email)
                VALUES (:id, :userId, :title, :description, :startsAt, :endsAt, :inApp, :email)
                """, params);
        return activity;
    }

    @Override
    public List<CalendarActivity> findOverlapping(UUID userId, Instant from, Instant until) {
        var params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("from", Timestamp.from(from))
                .addValue("until", Timestamp.from(until));

        return jdbc.query("""
                SELECT id, user_id, title, description, starts_at, ends_at, notify_in_app, notify_email
                FROM calendar_activities
                WHERE user_id = :userId AND starts_at < :until AND ends_at > :from
                ORDER BY starts_at, id
                """, params, rowMapper());
    }

    @Override
    public Optional<CalendarActivity> updateReminders(UUID userId, UUID id, boolean inApp, boolean email) {
        var params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("id", id)
                .addValue("inApp", inApp)
                .addValue("email", email);

        return jdbc.query("""
                UPDATE calendar_activities
                SET notify_in_app = :inApp, notify_email = :email, updated_at = CURRENT_TIMESTAMP
                WHERE id = :id AND user_id = :userId
                RETURNING id, user_id, title, description, starts_at, ends_at, notify_in_app, notify_email
                """, params, rowMapper()).stream().findFirst();
    }

    private RowMapper<CalendarActivity> rowMapper() {
        return (rs, rowNumber) -> new CalendarActivity(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("title"),
                rs.getString("description"),
                timestamp(rs, "starts_at"),
                timestamp(rs, "ends_at"),
                rs.getBoolean("notify_in_app"),
                rs.getBoolean("notify_email")
        );
    }

    private Instant timestamp(ResultSet rs, String column) throws SQLException {
        return rs.getTimestamp(column).toInstant();
    }
}
