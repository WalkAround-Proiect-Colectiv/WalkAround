package services.applicationapi.placesearch.service;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriBuilder;
import services.applicationapi.placesearch.dto.PlaceSearchResult;
import tools.jackson.databind.JsonNode;

/**
 * Fallback place search backed by OpenStreetMap Nominatim.
 *
 * <p>Returns the same {@link PlaceSearchResult} shape as {@link PhotonPlaceSearchProvider}, restricted to the
 * same Romania coverage rectangle and country code. Nominatim has no "bias towards a point" parameter, so the
 * map view is sent as a (non-bounded) viewbox, which ranks nearby results first. Calls are spaced at least a
 * second apart, as the public Nominatim usage policy requires.
 */
@Component
@ConditionalOnProperty(name = "app.place-search-fallback.provider", havingValue = "nominatim", matchIfMissing = true)
public class NominatimPlaceSearchProvider implements PlaceSearchProvider {

    private static final Logger log = LoggerFactory.getLogger(NominatimPlaceSearchProvider.class);
    // Same Romania coverage rectangle used by the map and by the Photon provider.
    private static final double COVERAGE_WEST = 19.5;
    private static final double COVERAGE_SOUTH = 43.4;
    private static final double COVERAGE_EAST = 30.0;
    private static final double COVERAGE_NORTH = 48.5;
    private static final long MIN_INTERVAL_MILLIS = 1100;
    // Nominatim accepts at most 40 results per request.
    private static final int MAX_LIMIT = 40;
    private final RestClient restClient;
    private final Object rateLock = new Object();
    private long lastCallMillis;

    public NominatimPlaceSearchProvider(@Qualifier("placeSearchFallbackRestClient") RestClient restClient) {
        this.restClient = restClient;
    }

    @Override
    public List<PlaceSearchResult> search(String query, double latitude, double longitude, int zoom, int limit) {
        JsonNode response;
        try {
            response = get(builder -> builder.path("/search")
                    .queryParam("q", "{q}")
                    .queryParam("format", "jsonv2")
                    .queryParam("addressdetails", 1)
                    .queryParam("countrycodes", "ro")
                    .queryParam("viewbox", viewbox(latitude, longitude, zoom))
                    .queryParam("bounded", 0)
                    .queryParam("limit", Math.min(Math.max(limit, 1), MAX_LIMIT))
                    .build(query));
        } catch (RuntimeException exception) {
            Throwable cause = rootCause(exception);
            log.warn("Nominatim place search failed; root cause: {}", cause.getClass().getSimpleName());
            throw new PlaceSearchUnavailableException("Place search is temporarily unavailable", exception);
        }

        if (response == null || !response.isArray()) {
            throw new PlaceSearchUnavailableException("Place search returned an invalid response");
        }

        List<PlaceSearchResult> results = new ArrayList<>();
        for (JsonNode place : response) {
            Double resultLatitude = number(place, "lat");
            Double resultLongitude = number(place, "lon");
            if (resultLatitude == null || resultLongitude == null) continue;
            if (!isWithinCoverage(resultLongitude, resultLatitude)) continue;

            JsonNode address = place.path("address");
            String countryCode = text(address, "country_code");
            if (countryCode == null || !"ro".equalsIgnoreCase(countryCode)) continue;
            String name = firstText(place, "name");
            if (name == null) name = text(address, "road");
            if (name == null) name = query;
            results.add(new PlaceSearchResult(name, detail(place, address), resultLatitude, resultLongitude));
        }
        return List.copyOf(results);
    }

    @Override
    public PlaceSearchResult reverse(double latitude, double longitude) {
        if (!isWithinCoverage(longitude, latitude)) {
            throw new InvalidPlaceSearchException("Location is outside the supported coverage area");
        }
        JsonNode response;
        try {
            response = get(builder -> builder.path("/reverse")
                    .queryParam("lat", latitude)
                    .queryParam("lon", longitude)
                    .queryParam("format", "jsonv2")
                    .queryParam("zoom", 18)
                    .queryParam("addressdetails", 1)
                    .queryParam("accept-language", "en")
                    .build());
        } catch (RuntimeException exception) {
            Throwable cause = rootCause(exception);
            log.warn("Nominatim reverse lookup failed; root cause: {}", cause.getClass().getSimpleName());
            throw new PlaceSearchUnavailableException("Place lookup is temporarily unavailable", exception);
        }

        // Nominatim answers HTTP 200 with {"error": "..."} when nothing is found at the coordinates.
        if (response == null || !response.isObject() || response.has("error") || !response.path("address").isObject()) {
            throw new PlaceSearchUnavailableException("Place lookup returned an invalid response");
        }
        JsonNode address = response.path("address");
        String countryCode = text(address, "country_code");
        if (countryCode == null || !"ro".equalsIgnoreCase(countryCode)) {
            throw new PlaceSearchUnavailableException("Place lookup returned an unsupported location");
        }
        String name = firstText(response, "name");
        if (name == null) {
            name = firstText(address, "road", "suburb", "city_district", "city", "town", "village", "municipality");
        }
        if (name == null) name = "Selected location";
        return new PlaceSearchResult(name, detail(response, address), latitude, longitude);
    }

    private JsonNode get(Function<UriBuilder, URI> uri) {
        synchronized (rateLock) {
            waitForRateLimit();
            try {
                return restClient.get().uri(uri).retrieve().body(JsonNode.class);
            } finally {
                lastCallMillis = System.currentTimeMillis();
            }
        }
    }

    private void waitForRateLimit() {
        long wait = lastCallMillis + MIN_INTERVAL_MILLIS - System.currentTimeMillis();
        if (wait > 0) {
            try {
                Thread.sleep(wait);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                throw new PlaceSearchUnavailableException("Place search was interrupted", exception);
            }
        }
    }

    /** A box around the map centre, about as wide as the visible map; only used to rank nearby results first. */
    private static String viewbox(double latitude, double longitude, int zoom) {
        double span = Math.min(Math.max(360.0 / Math.pow(2, zoom), 0.02), 10.0);
        return String.format(Locale.ROOT, "%.6f,%.6f,%.6f,%.6f",
                longitude - span, latitude + span, longitude + span, latitude - span);
    }

    private static boolean isWithinCoverage(double longitude, double latitude) {
        return longitude >= COVERAGE_WEST && longitude <= COVERAGE_EAST
                && latitude >= COVERAGE_SOUTH && latitude <= COVERAGE_NORTH;
    }

    private static Throwable rootCause(Throwable exception) {
        Throwable cause = exception;
        while (cause.getCause() != null && cause.getCause() != cause) {
            cause = cause.getCause();
        }
        return cause;
    }

    // Same layout as the Photon provider: street · city · state · country · kind of place.
    private static String detail(JsonNode place, JsonNode address) {
        List<String> parts = new ArrayList<>();
        addDistinct(parts, text(address, "road"));
        addDistinct(parts, firstText(address, "city", "town", "village", "municipality", "suburb"));
        addDistinct(parts, text(address, "state"));
        addDistinct(parts, text(address, "country"));
        String kind = text(place, "type");
        if (kind != null && !"yes".equals(kind)) addDistinct(parts, kind.replace('_', ' '));
        return String.join(" · ", parts);
    }

    private static Double number(JsonNode node, String field) {
        String value = text(node, field);
        if (value == null) return null;
        try {
            double parsed = Double.parseDouble(value);
            return Double.isFinite(parsed) ? parsed : null;
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    private static String firstText(JsonNode node, String... fields) {
        for (String field : fields) {
            String value = text(node, field);
            if (value != null) return value;
        }
        return null;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || !value.isTextual() || value.asText().isBlank() ? null : value.asText();
    }

    private static void addDistinct(List<String> parts, String value) {
        if (value != null && !parts.contains(value)) parts.add(value);
    }
}
