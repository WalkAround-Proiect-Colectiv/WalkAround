package services.applicationapi.journal.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JournalDayMediaRepository {

    public record Stored(UUID id, UUID dayId, String kind, String fileId, String filePath,
                         String sha256, Integer durationSeconds, String contentType, Long sizeBytes) {}

    private final JdbcTemplate jdbc;

    public JournalDayMediaRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean lockDay(UUID owner, UUID tripId, UUID dayId) {
        return !jdbc.query("""
                SELECT d.id FROM journal_days d
                JOIN journal_trips t ON t.id = d.trip_id
                WHERE t.owner_id = ? AND d.trip_id = ? AND d.id = ?
                FOR UPDATE OF d
                """, (result, row) -> result.getObject(1, UUID.class), owner, tripId, dayId).isEmpty();
    }

    public int count(UUID dayId) {
        Long count = jdbc.queryForObject("SELECT count(*) FROM journal_day_media WHERE day_id = ?",
                Long.class, dayId);
        return count == null ? 0 : Math.toIntExact(count);
    }

    public List<Stored> list(UUID dayId) {
        return jdbc.query("""
                SELECT * FROM journal_day_media WHERE day_id = ? ORDER BY created_at, id
                """, (result, row) -> map(result), dayId);
    }

    public Optional<Stored> find(UUID dayId, UUID mediaId) {
        return jdbc.query("SELECT * FROM journal_day_media WHERE day_id = ? AND id = ?",
                (result, row) -> map(result), dayId, mediaId).stream().findFirst();
    }

    public void create(UUID mediaId, UUID dayId, String kind, String fileId, String filePath,
                       String sha256, Integer durationSeconds, String contentType, long sizeBytes) {
        jdbc.update("""
                INSERT INTO journal_day_media(id, day_id, kind, file_id, file_path, sha256,
                    duration_seconds, content_type, size_bytes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, mediaId, dayId, kind, fileId, filePath, sha256, durationSeconds, contentType, sizeBytes);
    }

    public int delete(UUID dayId, UUID mediaId) {
        int deleted = jdbc.update("DELETE FROM journal_day_media WHERE day_id = ? AND id = ?", dayId, mediaId);
        if (deleted == 1) {
            jdbc.update("""
                    UPDATE journal_days d
                    SET description = jsonb_set(d.description, '{blocks}', (
                        SELECT COALESCE(jsonb_agg(item.block ORDER BY item.ordinal), '[]'::jsonb)
                        FROM jsonb_array_elements(d.description->'blocks')
                            WITH ORDINALITY AS item(block, ordinal)
                        WHERE item.block->>'mediaId' IS DISTINCT FROM ?
                    ))
                    WHERE d.id = ? AND d.description IS NOT NULL
                    """, mediaId.toString(), dayId);
        }
        return deleted;
    }

    private Stored map(ResultSet result) throws SQLException {
        return new Stored(result.getObject("id", UUID.class), result.getObject("day_id", UUID.class),
                result.getString("kind"), result.getString("file_id"), result.getString("file_path"),
                result.getString("sha256"), result.getObject("duration_seconds", Integer.class),
                result.getString("content_type"), result.getObject("size_bytes", Long.class));
    }
}
