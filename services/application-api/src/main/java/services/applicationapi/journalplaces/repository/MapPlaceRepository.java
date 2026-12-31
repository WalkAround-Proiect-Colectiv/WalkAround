package services.applicationapi.journalplaces.repository;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import services.applicationapi.configuration.MapPoiDatabase;
import services.applicationapi.journalplaces.service.PoiId;

/** Reads places from the map database, the same data the application map draws. */
@Repository
public class MapPlaceRepository {

    /** Places worth visiting. Shops, banks, parking and similar map places are left out on purpose. */
    static final Set<String> VISITABLE_TYPES = Set.of(
            "restaurant", "cafe", "bar", "pub", "fast_food", "food_court", "ice_cream", "biergarten",
            "bakery", "pastry", "confectionery",
            "museum", "gallery", "theatre", "arts_centre", "cinema", "library", "planetarium",
            "attraction", "viewpoint", "artwork", "zoo", "aquarium", "theme_park",
            "place_of_worship", "monastery",
            "hotel", "guest_house", "hostel", "motel", "chalet", "alpine_hut", "camp_site");

    // The (osm_type, osm_id) index answers this, however many places the map has.
    private static final String FIND = """
            SELECT f.osm_type, f.osm_id, left(btrim(f.name), 200) AS name, f.class,
                   ST_Y(ST_Transform(f.geom, 4326)) AS latitude,
                   ST_X(ST_Transform(f.geom, 4326)) AS longitude
            FROM osm.features f
            WHERE (f.osm_type, f.osm_id) IN (:ids)
              AND f.kind = 'poi' AND f.class IN (:types) AND btrim(f.name) <> ''
            """;

    public record MapPlace(PoiId id, String name, String type, double latitude, double longitude) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public MapPlaceRepository(MapPoiDatabase database) {
        this.jdbc = database.jdbcTemplate();
    }

    /** The visitable places among {@code ids}; ids that are not on the map are missing from the result. */
    public Map<PoiId, MapPlace> findVisitable(Collection<PoiId> ids) {
        if (ids.isEmpty()) return Map.of();
        List<Object[]> pairs = ids.stream().distinct().map(id -> new Object[]{id.osmType(), id.osmId()}).toList();
        var parameters = new MapSqlParameterSource().addValue("ids", pairs).addValue("types", VISITABLE_TYPES);
        Map<PoiId, MapPlace> places = new HashMap<>();
        jdbc.query(FIND, parameters, result -> {
            PoiId id = new PoiId(result.getString("osm_type"), result.getLong("osm_id"));
            places.put(id, new MapPlace(id, result.getString("name"), result.getString("class"),
                    result.getDouble("latitude"), result.getDouble("longitude")));
        });
        return places;
    }
}
