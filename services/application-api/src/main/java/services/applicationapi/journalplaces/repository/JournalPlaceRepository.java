package services.applicationapi.journalplaces.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.journalplaces.dto.JournalPlace;

/** Saved places. Every query goes through the trip's owner, so other users' trips look like missing ones. */
@Repository
public class JournalPlaceRepository {

    public record Trip(UUID id, String destinationCity, String countryCode) {
    }

    private static final String COLUMNS =
            "p.id, p.poi_id, p.name, p.place_type, p.address, p.latitude, p.longitude, p.created_at";

    private final JdbcTemplate jdbc;

    public JournalPlaceRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Trip> findTrip(UUID ownerId, UUID tripId) {
        return trip("", ownerId, tripId);
    }

    /** Locks the trip row, so two simultaneous adds cannot both pass the per-trip limit. */
    public Optional<Trip> lockTrip(UUID ownerId, UUID tripId) {
        return trip(" FOR UPDATE", ownerId, tripId);
    }

    public List<JournalPlace> list(UUID ownerId, UUID tripId) {
        return jdbc.query("SELECT " + COLUMNS + """
                 FROM journal_places p
                JOIN journal_trips t ON t.id = p.trip_id
                WHERE t.owner_id = ? AND p.trip_id = ?
                ORDER BY p.created_at, p.id
                """, (result, row) -> place(result), ownerId, tripId);
    }

    public Optional<JournalPlace> findByPoi(UUID tripId, String poiId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM journal_places p WHERE p.trip_id = ? AND p.poi_id = ?",
                (result, row) -> place(result), tripId, poiId).stream().findFirst();
    }

    public int count(UUID tripId) {
        Integer count = jdbc.queryForObject("SELECT count(*) FROM journal_places WHERE trip_id = ?", Integer.class, tripId);
        return count == null ? 0 : count;
    }

    public void insert(UUID id, UUID tripId, MapPlaceRepository.MapPlace place, String address) {
        jdbc.update("""
                INSERT INTO journal_places(id, trip_id, poi_id, name, place_type, address, latitude, longitude)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, id, tripId, place.id().toString(), place.name(), place.type(), address,
                place.latitude(), place.longitude());
    }

    public boolean delete(UUID ownerId, UUID tripId, UUID placeId) {
        return jdbc.update("""
                DELETE FROM journal_places p USING journal_trips t
                WHERE t.id = p.trip_id AND t.owner_id = ? AND p.trip_id = ? AND p.id = ?
                """, ownerId, tripId, placeId) > 0;
    }

    private Optional<Trip> trip(String suffix, UUID ownerId, UUID tripId) {
        return jdbc.query("SELECT id, destination_city, country_code FROM journal_trips WHERE owner_id = ? AND id = ?" + suffix,
                (result, row) -> new Trip(result.getObject("id", UUID.class), result.getString("destination_city"),
                        result.getString("country_code")), ownerId, tripId).stream().findFirst();
    }

    private static JournalPlace place(ResultSet result) throws SQLException {
        return new JournalPlace(result.getObject("id", UUID.class), result.getString("poi_id"),
                result.getString("name"), result.getString("place_type"), result.getString("address"),
                result.getDouble("latitude"), result.getDouble("longitude"),
                result.getTimestamp("created_at").toInstant());
    }
}
