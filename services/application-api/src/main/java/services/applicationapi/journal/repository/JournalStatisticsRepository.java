package services.applicationapi.journal.repository;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.journal.dto.JournalStatistics;

@Repository
public class JournalStatisticsRepository {
    private final JdbcTemplate jdbc;

    public JournalStatisticsRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public JournalStatistics get(UUID owner) {
        // Match the destinations and geolocated day entries shown by the visited-cities map.
        // Aggregate in one query so all counters use the same database snapshot.
        return jdbc.queryForObject("""
                WITH owner_trips AS (
                    SELECT id, destination_city, country_code FROM journal_trips WHERE owner_id = ?
                ), places AS (
                    SELECT destination_city AS city, country_code FROM owner_trips
                    UNION ALL
                    SELECT d.location_name, t.country_code
                    FROM journal_days d JOIN owner_trips t ON t.id = d.trip_id
                    WHERE d.location_name IS NOT NULL
                      AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL
                ), visited AS (
                    SELECT DISTINCT upper(btrim(country_code)) AS country, lower(btrim(city)) AS city
                    FROM places WHERE btrim(city) <> ''
                ), targets AS (
                    SELECT DISTINCT upper(btrim(country_code)), lower(btrim(city_name))
                    FROM journal_wish_list_cities WHERE owner_id = ?
                )
                SELECT (SELECT count(DISTINCT country) FROM visited) AS countries_visited,
                       (SELECT count(*) FROM visited) AS cities_visited,
                       (SELECT count(*) FROM targets) AS target_cities
                """, (result, row) -> new JournalStatistics(result.getLong("countries_visited"),
                        result.getLong("cities_visited"), result.getLong("target_cities")), owner, owner);
    }
}
