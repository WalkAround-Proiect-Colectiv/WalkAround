package services.applicationapi.journalplaces.service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

/** Searches Photon (OpenStreetMap data), whose results carry the same OpenStreetMap ids as the application map. */
@Component
public class PhotonPlaceTextSearch implements PlaceTextSearch {

    private static final Logger log = LoggerFactory.getLogger(PhotonPlaceTextSearch.class);

    /** More than we show, because results that are not on the map are dropped afterwards. */
    private static final int LIMIT = 40;
    private static final int ADDRESS_MAX_LENGTH = 300;
    private static final int CITY_CACHE_SIZE = 200;
    /**
     * Streets, towns and similar are excluded. Asking only for wanted types would lose places such as Bran Castle,
     * which Photon lists as a building.
     */
    private static final Object[] EXCLUDED =
            {"!highway", "!place", "!boundary", "!waterway", "!railway", "!landuse", "!public_transport"};

    private record Point(double latitude, double longitude) {
    }

    private final RestClient photon;
    private final Map<String, Point> cityCache = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Point> eldest) {
            return size() > CITY_CACHE_SIZE;
        }
    });

    public PhotonPlaceTextSearch(@Qualifier("journalPlacesRestClient") RestClient photon) {
        this.photon = photon;
    }

    @Override
    public List<Match> search(String query, String city) {
        Optional<Point> near = locateCity(city);
        JsonNode features = features(photon.get().uri(builder -> {
            builder.path("/api").queryParam("q", "{query}").queryParam("countrycode", "ro")
                    .queryParam("limit", LIMIT).queryParam("osm_tag", EXCLUDED);
            near.ifPresent(point -> builder.queryParam("lat", point.latitude())
                    .queryParam("lon", point.longitude()).queryParam("zoom", 12));
            return builder.build(query);
        }).retrieve().body(JsonNode.class));

        List<Match> matches = new ArrayList<>();
        Set<PoiId> seen = new LinkedHashSet<>();
        for (JsonNode feature : features) {
            JsonNode properties = feature.path("properties");
            if (!"ro".equalsIgnoreCase(properties.path("countrycode").asString(""))) continue;
            PoiId.parse("osm:" + properties.path("osm_type").asString("").toLowerCase(Locale.ROOT)
                            + "/" + properties.path("osm_id").asLong(0))
                    .filter(seen::add)
                    .ifPresent(id -> matches.add(new Match(id, address(properties))));
        }
        return matches;
    }

    /** The trip's city only improves the order of results, so the search continues without it when this fails. */
    private Optional<Point> locateCity(String city) {
        String key = city.strip().toLowerCase(Locale.ROOT);
        Point cached = cityCache.get(key);
        if (cached != null) return Optional.of(cached);
        try {
            JsonNode coordinates = features(photon.get().uri(builder -> builder.path("/api")
                    .queryParam("q", "{city}").queryParam("countrycode", "ro").queryParam("limit", 1)
                    .queryParam("osm_tag", "place:city", "place:town", "place:village")
                    .build(city)).retrieve().body(JsonNode.class)).path(0).path("geometry").path("coordinates");
            if (!coordinates.path(0).isNumber() || !coordinates.path(1).isNumber()) return Optional.empty();
            Point point = new Point(coordinates.get(1).asDouble(), coordinates.get(0).asDouble());
            cityCache.put(key, point);
            return Optional.of(point);
        } catch (RuntimeException exception) {
            log.warn("Could not locate a trip city for journal places: {}", exception.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private static JsonNode features(JsonNode response) {
        JsonNode features = response == null ? null : response.get("features");
        if (features == null || !features.isArray()) throw new IllegalStateException("Invalid Photon response");
        return features;
    }

    private static String address(JsonNode properties) {
        String street = properties.path("street").asString("").strip();
        String number = properties.path("housenumber").asString("").strip();
        Set<String> parts = new LinkedHashSet<>();
        if (!street.isEmpty()) parts.add(number.isEmpty() ? street : street + " " + number);
        parts.add(properties.path("city").asString("").strip());
        parts.add(properties.path("county").asString("").strip());
        parts.remove("");
        String address = String.join(", ", parts).replaceAll("\\p{Cntrl}", " ");
        if (address.isBlank()) return null;
        return address.length() <= ADDRESS_MAX_LENGTH ? address : address.substring(0, ADDRESS_MAX_LENGTH);
    }
}
