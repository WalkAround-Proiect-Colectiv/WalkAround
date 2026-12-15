package services.applicationapi.journal.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.journal.dto.JournalNote;

@Repository
public class JournalNoteRepository {

    public record Stored(JournalNote note, String fingerprint) {}

    private final JdbcTemplate jdbc;

    public JournalNoteRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<JournalNote> listByTrip(UUID owner, UUID tripId) {
        return jdbc.query("""
                SELECT n.id, n.trip_id, n.title, n.content, n.request_fingerprint, n.created_at, n.updated_at
                FROM journal_notes n
                JOIN journal_trips t ON t.id = n.trip_id
                WHERE t.owner_id = ? AND n.trip_id = ?
                ORDER BY n.updated_at DESC, n.id DESC
                """, (result, row) -> note(result), owner, tripId);
    }

    public Optional<Stored> find(UUID owner, UUID tripId, UUID noteId) {
        return jdbc.query("""
                SELECT n.id, n.trip_id, n.title, n.content, n.request_fingerprint, n.created_at, n.updated_at
                FROM journal_notes n
                JOIN journal_trips t ON t.id = n.trip_id
                WHERE t.owner_id = ? AND n.trip_id = ? AND n.id = ?
                """, (result, row) -> stored(result), owner, tripId, noteId)
                .stream()
                .findFirst();
    }

    public JournalNote create(UUID owner, UUID tripId, UUID noteId, String title, String content, String fingerprint) {
        jdbc.update("""
                INSERT INTO journal_notes(id, trip_id, title, content, request_fingerprint)
                VALUES (?, ?, ?, ?, ?)
                """, noteId, tripId, title, content, fingerprint);
        return find(owner, tripId, noteId).orElseThrow().note();
    }

    public Optional<JournalNote> update(UUID owner, UUID tripId, UUID noteId, String title, String content) {
        int updated = jdbc.update("""
                UPDATE journal_notes n
                SET title = ?, content = ?, updated_at = clock_timestamp()
                FROM journal_trips t
                WHERE t.id = n.trip_id AND t.owner_id = ? AND n.trip_id = ? AND n.id = ?
                """, title, content, owner, tripId, noteId);
        if (updated == 0) {
            return Optional.empty();
        }
        return find(owner, tripId, noteId).map(Stored::note);
    }

    public int delete(UUID owner, UUID tripId, UUID noteId) {
        return jdbc.update("""
                DELETE FROM journal_notes n
                USING journal_trips t
                WHERE t.id = n.trip_id AND t.owner_id = ? AND n.trip_id = ? AND n.id = ?
                """, owner, tripId, noteId);
    }

    private Stored stored(ResultSet result) throws SQLException {
        return new Stored(note(result), result.getString("request_fingerprint"));
    }

    private JournalNote note(ResultSet result) throws SQLException {
        return new JournalNote(
                result.getObject("id", UUID.class),
                result.getObject("trip_id", UUID.class),
                result.getString("title"),
                result.getString("content"),
                result.getTimestamp("created_at").toInstant(),
                result.getTimestamp("updated_at").toInstant()
        );
    }
}