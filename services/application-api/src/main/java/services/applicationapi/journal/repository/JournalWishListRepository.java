package services.applicationapi.journal.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JournalWishListRepository {
    public record City(UUID id, String city, String countryCode, double latitude,
                       double longitude, Instant createdAt) {}

    private final JdbcTemplate jdbc;

    public JournalWishListRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public List<City> list(UUID owner) {
        return jdbc.query("""
                SELECT id, city_name, country_code, latitude, longitude, created_at
                FROM journal_wish_list_cities WHERE owner_id = ? ORDER BY created_at DESC, id DESC
                """, (result, row) -> new City(result.getObject("id", UUID.class),
                result.getString("city_name"), result.getString("country_code"),
                result.getDouble("latitude"), result.getDouble("longitude"),
                result.getTimestamp("created_at").toInstant()), owner);
    }

    public City add(UUID owner, String city, String countryCode, double latitude, double longitude) {
        jdbc.update("""
                INSERT INTO journal_wish_list_cities(id, owner_id, city_name, country_code, latitude, longitude)
                VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
                """, UUID.randomUUID(), owner, city, countryCode, latitude, longitude);
        return find(owner, city, countryCode).orElseThrow();
    }

    public Optional<City> find(UUID owner, String city, String countryCode) {
        return jdbc.query("""
                SELECT id, city_name, country_code, latitude, longitude, created_at
                FROM journal_wish_list_cities
                WHERE owner_id = ? AND country_code = ? AND lower(city_name) = lower(?)
                """, (result, row) -> new City(result.getObject("id", UUID.class),
                result.getString("city_name"), result.getString("country_code"),
                result.getDouble("latitude"), result.getDouble("longitude"),
                result.getTimestamp("created_at").toInstant()), owner, countryCode, city).stream().findFirst();
    }

    public boolean delete(UUID owner, UUID id) {
        return jdbc.update("DELETE FROM journal_wish_list_cities WHERE owner_id = ? AND id = ?", owner, id) > 0;
    }
}
