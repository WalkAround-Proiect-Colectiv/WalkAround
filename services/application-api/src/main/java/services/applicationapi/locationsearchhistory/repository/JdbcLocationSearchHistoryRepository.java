package services.applicationapi.locationsearchhistory.repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.locationsearchhistory.dto.LocationSearchEntry;
import services.applicationapi.locationsearchhistory.dto.LocationViewEntry;

@Repository
public class JdbcLocationSearchHistoryRepository implements LocationSearchHistoryRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public JdbcLocationSearchHistoryRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void upsertSearch(UUID userId, String query, String queryKey) {
        jdbc.update("""
                INSERT INTO location_searches (id, user_id, query, query_key, searched_at)
                VALUES (:id, :userId, :query, :queryKey, clock_timestamp())
                ON CONFLICT (user_id, query_key)
                DO UPDATE SET query = EXCLUDED.query, searched_at = EXCLUDED.searched_at
                """, new MapSqlParameterSource()
                .addValue("id", UUID.randomUUID())
                .addValue("userId", userId)
                .addValue("query", query)
                .addValue("queryKey", queryKey));
    }

    @Override
    public void upsertView(UUID userId, String name, String detail, double latitude, double longitude) {
        jdbc.update("""
                INSERT INTO location_views (id, user_id, name, detail, latitude, longitude, viewed_at)
                VALUES (:id, :userId, :name, :detail, :latitude, :longitude, clock_timestamp())
                ON CONFLICT (user_id, name, latitude, longitude)
                DO UPDATE SET detail = EXCLUDED.detail, viewed_at = EXCLUDED.viewed_at
                """, new MapSqlParameterSource()
                .addValue("id", UUID.randomUUID())
                .addValue("userId", userId)
                .addValue("name", name)
                .addValue("detail", detail)
                .addValue("latitude", latitude)
                .addValue("longitude", longitude));
    }

    @Override
    public void trimSearches(UUID userId, int keep) {
        jdbc.update("""
                DELETE FROM location_searches
                WHERE user_id = :userId
                  AND id NOT IN (
                      SELECT id FROM location_searches
                      WHERE user_id = :userId
                      ORDER BY searched_at DESC, id DESC
                      LIMIT :keep
                  )
                """, Map.of("userId", userId, "keep", keep));
    }

    @Override
    public void trimViews(UUID userId, int keep) {
        jdbc.update("""
                DELETE FROM location_views
                WHERE user_id = :userId
                  AND id NOT IN (
                      SELECT id FROM location_views
                      WHERE user_id = :userId
                      ORDER BY viewed_at DESC, id DESC
                      LIMIT :keep
                  )
                """, Map.of("userId", userId, "keep", keep));
    }

    @Override
    public List<LocationSearchEntry> findRecentSearches(UUID userId, int limit) {
        return jdbc.query("""
                SELECT id, query, searched_at
                FROM location_searches
                WHERE user_id = :userId
                ORDER BY searched_at DESC, id DESC
                LIMIT :limit
                """, Map.of("userId", userId, "limit", limit), (rs, rowNum) -> new LocationSearchEntry(
                rs.getObject("id", UUID.class),
                rs.getString("query"),
                rs.getObject("searched_at", OffsetDateTime.class).toInstant()));
    }

    @Override
    public List<LocationViewEntry> findRecentViews(UUID userId, int limit) {
        return jdbc.query("""
                SELECT id, name, detail, latitude, longitude, viewed_at
                FROM location_views
                WHERE user_id = :userId
                ORDER BY viewed_at DESC, id DESC
                LIMIT :limit
                """, Map.of("userId", userId, "limit", limit), (rs, rowNum) -> new LocationViewEntry(
                rs.getObject("id", UUID.class),
                rs.getString("name"),
                rs.getString("detail"),
                rs.getDouble("latitude"),
                rs.getDouble("longitude"),
                rs.getObject("viewed_at", OffsetDateTime.class).toInstant()));
    }

    @Override
    public void deleteSearches(UUID userId) {
        jdbc.update("DELETE FROM location_searches WHERE user_id = :userId", Map.of("userId", userId));
    }

    @Override
    public void deleteViews(UUID userId) {
        jdbc.update("DELETE FROM location_views WHERE user_id = :userId", Map.of("userId", userId));
    }
}
