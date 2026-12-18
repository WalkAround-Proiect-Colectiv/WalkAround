package services.applicationapi.journal.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.journal.dto.JournalDay;
import services.applicationapi.journal.dto.JournalDayRequest;
import tools.jackson.databind.ObjectMapper;

@Repository
public class JournalDayRepository {

    private static final String RICH_PREFIX = "WA_RICH_TEXT_V2:";
    private static final String LEGACY_PREFIX = "WA_RICH_TEXT_V1:";

    public record Stored(JournalDay day, String fingerprint, String coverFileId, String coverPath) {}

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public JournalDayRepository(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public List<Stored> list(UUID owner, UUID tripId) {
        return jdbc.query("""
                SELECT d.* FROM journal_days d
                JOIN journal_trips t ON t.id = d.trip_id
                WHERE t.owner_id = ? AND d.trip_id = ?
                ORDER BY d.occurred_at, d.id
                """, (result, row) -> map(result), owner, tripId);
    }

    public record VisitedPlace(UUID tripId, UUID dayId, String city, String countryCode,
                               Double latitude, Double longitude, String coverPath) {}

    public List<VisitedPlace> visitedPlaces(UUID owner) {
        return jdbc.query("""
                SELECT t.id AS trip_id, NULL::uuid AS day_id, t.destination_city AS location_name,
                       t.country_code, NULL::double precision AS latitude, NULL::double precision AS longitude,
                       t.cover_image_file_path, t.start_date::timestamp AS visited_at
                FROM journal_trips t WHERE t.owner_id = ?
                UNION ALL
                SELECT d.trip_id, d.id AS day_id, d.location_name, t.country_code,
                       d.latitude, d.longitude, d.cover_image_file_path, d.occurred_at AS visited_at
                FROM journal_days d JOIN journal_trips t ON t.id = d.trip_id
                WHERE t.owner_id = ? AND d.location_name IS NOT NULL
                  AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL
                ORDER BY visited_at DESC, trip_id
                """, (result, row) -> new VisitedPlace(
                result.getObject("trip_id", UUID.class), result.getObject("day_id", UUID.class),
                result.getString("location_name"), result.getString("country_code"),
                result.getObject("latitude", Double.class), result.getObject("longitude", Double.class),
                result.getString("cover_image_file_path")), owner, owner);
    }

    public Optional<Stored> find(UUID owner, UUID tripId, UUID id) {
        return jdbc.query("""
                SELECT d.* FROM journal_days d
                JOIN journal_trips t ON t.id = d.trip_id
                WHERE t.owner_id = ? AND d.trip_id = ? AND d.id = ?
                """, (result, row) -> map(result), owner, tripId, id).stream().findFirst();
    }

    public List<String> fileIdsForTrip(UUID tripId) {
        return jdbc.query("""
                SELECT cover_image_file_id FROM journal_days
                WHERE trip_id = ? AND cover_image_file_id IS NOT NULL
                UNION ALL
                SELECT m.file_id FROM journal_day_media m
                JOIN journal_days d ON d.id = m.day_id
                WHERE d.trip_id = ?
                """, (result, row) -> result.getString(1), tripId, tripId);
    }

    public List<String> fileIdsForDay(UUID dayId) {
        return jdbc.query("""
                SELECT cover_image_file_id FROM journal_days
                WHERE id = ? AND cover_image_file_id IS NOT NULL
                UNION ALL
                SELECT file_id FROM journal_day_media WHERE day_id = ?
                """, (result, row) -> result.getString(1), dayId, dayId);
    }

    public boolean mediaBelongsToAnotherDay(UUID dayId, UUID mediaId) {
        Boolean foreign = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM journal_day_media WHERE id = ? AND day_id <> ?
                )
                """, Boolean.class, mediaId, dayId);
        return Boolean.TRUE.equals(foreign);
    }

    public boolean hasDayOutside(UUID tripId, LocalDate start, LocalDate end) {
        Long count = jdbc.queryForObject("""
                SELECT count(*) FROM journal_days
                WHERE trip_id = ? AND (occurred_at::date < ? OR occurred_at::date > ?)
                """, Long.class, tripId, start, end);
        return count != null && count > 0;
    }

    public void create(UUID tripId, JournalDayRequest request, String fingerprint) {
        jdbc.update("""
                INSERT INTO journal_days(id, trip_id, title, description, occurred_at,
                    location_name, location_detail, latitude, longitude, request_fingerprint, tags)
                VALUES (?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?, ?, ?::jsonb)
                """, request.requestId(), tripId, request.title().strip(),
                databaseDescription(request.description()), request.occurredAt(),
                request.locationName() == null ? null : request.locationName().strip(),
                request.locationDetail() == null ? null : request.locationDetail().strip(), request.latitude(),
                request.longitude(), fingerprint, json.writeValueAsString(request.tags()));
    }

    public int update(UUID owner, UUID tripId, UUID dayId, JournalDayRequest request) {
        return jdbc.update("""
                UPDATE journal_days d
                SET title = ?, description = ?::jsonb, occurred_at = ?, location_name = ?, location_detail = ?,
                    latitude = ?, longitude = ?, tags = ?::jsonb
                FROM journal_trips t
                WHERE d.id = ? AND d.trip_id = ? AND t.id = d.trip_id AND t.owner_id = ?
                """, request.title().strip(), databaseDescription(request.description()), request.occurredAt(),
                optionalText(request.locationName()), optionalText(request.locationDetail()),
                request.latitude(), request.longitude(), json.writeValueAsString(request.tags()), dayId, tripId, owner);
    }

    public int delete(UUID owner, UUID tripId, UUID dayId) {
        return jdbc.update("""
                DELETE FROM journal_days d
                USING journal_trips t
                WHERE d.id = ? AND d.trip_id = ? AND t.id = d.trip_id AND t.owner_id = ?
                """, dayId, tripId, owner);
    }

    public void updateCover(UUID tripId, UUID id, String fileId, String path) {
        jdbc.update("""
                UPDATE journal_days SET cover_image_file_id = ?, cover_image_file_path = ?
                WHERE trip_id = ? AND id = ?
                """, fileId, path, tripId, id);
    }

    private Stored map(ResultSet result) throws SQLException {
        return new Stored(new JournalDay(
                result.getObject("id", UUID.class), result.getObject("trip_id", UUID.class),
                result.getString("title"), responseDescription(result.getString("description")),
                result.getObject("occurred_at", LocalDateTime.class), result.getString("location_name"),
                result.getString("location_detail"), result.getObject("latitude", Double.class),
                result.getObject("longitude", Double.class),
                result.getTimestamp("created_at").toInstant(), null, null, List.of(), readTags(result)),
                result.getString("request_fingerprint"), result.getString("cover_image_file_id"),
                result.getString("cover_image_file_path"));
    }

    private List<String> readTags(ResultSet result) throws SQLException {
        var stored = json.readTree(result.getString("tags"));
        var tags = new ArrayList<String>();
        for (var tag : stored) tags.add(tag.asText());
        return List.copyOf(tags);
    }

    private String optionalText(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private String databaseDescription(String description) {
        if (description == null || description.isBlank()) return null;
        if (description.startsWith(RICH_PREFIX)) return description.substring(RICH_PREFIX.length());
        if (description.startsWith(LEGACY_PREFIX)) {
            var old = json.readTree(description.substring(LEGACY_PREFIX.length()));
            return json.writeValueAsString(Map.of("version", 2, "blocks", List.of(Map.of(
                    "type", "text", "text", old.path("text"), "runs", old.path("runs")))));
        }
        return json.writeValueAsString(Map.of("version", 2, "blocks", List.of(Map.of(
                "type", "text", "text", description.strip(), "runs", List.of()))));
    }

    private String responseDescription(String description) {
        return description == null ? null : RICH_PREFIX + description;
    }
}
