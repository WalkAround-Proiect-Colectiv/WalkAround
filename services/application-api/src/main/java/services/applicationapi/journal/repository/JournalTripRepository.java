package services.applicationapi.journal.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.journal.dto.JournalTrip;

@Repository
public class JournalTripRepository {
    public record Stored(JournalTrip trip, String fingerprint, String coverImageFileId, String coverImageFilePath) {
        public Stored(JournalTrip trip, String fingerprint) {
            this(trip, fingerprint, null, null);
        }
    }

    private final JdbcTemplate jdbc;

    public JournalTripRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public boolean lockOwner(UUID owner) {
        return !jdbc.query("SELECT id FROM users WHERE id = ? FOR UPDATE",
                (result, row) -> result.getObject(1, UUID.class), owner).isEmpty();
    }

    public Optional<Stored> find(UUID owner, UUID id) {
        return jdbc.query("SELECT * FROM journal_trips WHERE owner_id = ? AND id = ?",
                (result, row) -> stored(result), owner, id).stream().findFirst();
    }

    public List<Stored> listStored(UUID owner, int page) {
        return jdbc.query("SELECT * FROM journal_trips WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT 21 OFFSET ?",
                (result, row) -> stored(result), owner, page * 20);
    }

    public List<JournalTrip> list(UUID owner, int page) {
        return listStored(owner, page).stream().map(Stored::trip).toList();
    }

    public List<Stored> searchStored(UUID owner, String query, int page) {
        String pattern = "%" + escapeLike(query) + "%";
        return jdbc.query("""
                WITH search AS (
                    SELECT ?::text AS term, ?::text AS pattern
                )
                SELECT jt.*
                FROM journal_trips jt
                CROSS JOIN search s
                WHERE jt.owner_id = ?
                  AND (
                      jt.title ILIKE s.pattern ESCAPE '\\'
                      OR jt.destination_city ILIKE s.pattern ESCAPE '\\'
                      OR (jt.title || ' ' || jt.destination_city) ILIKE s.pattern ESCAPE '\\'
                      OR (
                          char_length(s.term) >= 3
                          AND GREATEST(
                              word_similarity(s.term, jt.title),
                              word_similarity(s.term, jt.destination_city),
                              word_similarity(s.term, jt.title || ' ' || jt.destination_city)
                          ) >= 0.35
                      )
                  )
                ORDER BY
                    CASE
                        WHEN jt.title ILIKE s.pattern ESCAPE '\\' OR jt.destination_city ILIKE s.pattern ESCAPE '\\' THEN 1
                        ELSE 0
                    END DESC,
                    GREATEST(
                        word_similarity(s.term, jt.title),
                        word_similarity(s.term, jt.destination_city),
                        word_similarity(s.term, jt.title || ' ' || jt.destination_city)
                    ) DESC,
                    jt.created_at DESC,
                    jt.id DESC
                LIMIT 21 OFFSET ?
                """,
                (result, row) -> stored(result),
                query, pattern, owner, page * 20);
    }

    private static String escapeLike(String value) {
        return value
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    public JournalTrip create(UUID owner, JournalTrip trip, String fingerprint) {
        jdbc.update("""
                INSERT INTO journal_trips(id, owner_id, title, description, destination_city, country_code,
                    country_name, start_date, end_date, source_plan_id, request_fingerprint)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, trip.id(), owner, trip.title(), trip.description(), trip.destinationCity(), trip.countryCode(),
                trip.countryName(), trip.startDate(), trip.endDate(), trip.sourcePlanId(), fingerprint);
        return find(owner, trip.id()).orElseThrow().trip();
    }

    public JournalTrip update(UUID owner, JournalTrip trip) {
        jdbc.update("""
                UPDATE journal_trips SET title = ?, description = ?, destination_city = ?, country_code = ?,
                    country_name = ?, start_date = ?, end_date = ?, updated_at = clock_timestamp()
                WHERE owner_id = ? AND id = ?
                """, trip.title(), trip.description(), trip.destinationCity(), trip.countryCode(), trip.countryName(),
                trip.startDate(), trip.endDate(), owner, trip.id());
        return find(owner, trip.id()).orElseThrow().trip();
    }

    public int updateCoverImage(UUID owner, UUID id, String fileId, String filePath) {
        return jdbc.update("""
                UPDATE journal_trips
                SET cover_image_file_id = ?, cover_image_file_path = ?, updated_at = clock_timestamp()
                WHERE owner_id = ? AND id = ?
                """, fileId, filePath, owner, id);
    }

    public int delete(UUID owner, UUID id) {
        return jdbc.update("DELETE FROM journal_trips WHERE owner_id = ? AND id = ?", owner, id);
    }

    private Stored stored(ResultSet result) throws SQLException {
        return new Stored(
                trip(result),
                result.getString("request_fingerprint"),
                result.getString("cover_image_file_id"),
                result.getString("cover_image_file_path")
        );
    }

    private JournalTrip trip(ResultSet result) throws SQLException {
        return new JournalTrip(
                result.getObject("id", UUID.class),
                result.getString("title"),
                result.getString("description"),
                result.getString("destination_city"),
                result.getString("country_code"),
                result.getString("country_name"),
                result.getObject("start_date", java.time.LocalDate.class),
                result.getObject("end_date", java.time.LocalDate.class),
                result.getObject("source_plan_id", UUID.class),
                result.getTimestamp("created_at").toInstant(),
                result.getTimestamp("updated_at").toInstant()
        );
    }
}