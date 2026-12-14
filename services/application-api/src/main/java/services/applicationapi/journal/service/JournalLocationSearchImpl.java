package services.applicationapi.journal.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import services.applicationapi.journal.repository.JournalTripRepository;
import services.applicationapi.placesearch.config.PlaceSearchFallbackProperties;
import services.applicationapi.placesearch.config.PlaceSearchProperties;
import services.applicationapi.placesearch.dto.PlaceSearchResult;
import tools.jackson.databind.JsonNode;

@Service
public class JournalLocationSearchImpl implements JournalLocationSearch {
    private static final Logger log = LoggerFactory.getLogger(JournalLocationSearchImpl.class);

    private final JournalTripRepository trips;
    private final RestClient photon;
    private final RestClient nominatim;
    private final PlaceSearchProperties properties;
    private final PlaceSearchFallbackProperties fallbackProperties;
    private final Object rateLock = new Object();
    private long lastFallbackCall;

    public JournalLocationSearchImpl(JournalTripRepository trips,
                                     @Qualifier("photonRestClient") RestClient photon,
                                     @Qualifier("placeSearchFallbackRestClient") RestClient nominatim,
                                     PlaceSearchProperties properties,
                                     PlaceSearchFallbackProperties fallbackProperties) {
        this.trips = trips;
        this.photon = photon;
        this.nominatim = nominatim;
        this.properties = properties;
        this.fallbackProperties = fallbackProperties;
    }

    @Override
    public List<PlaceSearchResult> search(UUID owner, UUID tripId, String query) {
        var trip = trips.find(owner, tripId)
                .orElseThrow(() -> new JournalDayException(HttpStatus.NOT_FOUND, "Journal trip not found."));
        if (query == null || query.strip().length() < 2 || query.length() > 120 ||
                query.codePoints().anyMatch(Character::isISOControl)) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Search text must contain 2 to 120 valid characters.");
        }
        String country = trip.trip().countryCode().toLowerCase(Locale.ROOT);
        try {
            return searchPhoton(query.strip(), country);
        } catch (RuntimeException primaryFailure) {
            log.warn("Photon journal place search failed for trip {}; using fallback: {}",
                    tripId, failureSummary(primaryFailure));
            if (!"nominatim".equalsIgnoreCase(fallbackProperties.provider())) {
                throw unavailable();
            }
            try {
                List<PlaceSearchResult> matches = searchNominatim(query.strip(), country);
                if (matches.isEmpty()) log.info("Nominatim found no journal places for trip {}", tripId);
                return matches;
            } catch (RuntimeException fallbackFailure) {
                log.warn("Nominatim journal place search failed for trip {}: {}",
                        tripId, failureSummary(fallbackFailure));
                throw unavailable();
            }
        }
    }

    private List<PlaceSearchResult> searchPhoton(String query, String country) {
        JsonNode response = photon.get().uri(builder -> builder.path("/api")
                .queryParam("q", "{query}")
                .queryParam("countrycode", country)
                .queryParam("limit", Math.min(properties.maxResults(), 10))
                .build(query)).retrieve().body(JsonNode.class);
        JsonNode features = response == null ? null : response.path("features");
        if (features == null || !features.isArray()) throw new IllegalStateException("Invalid Photon response");
        List<PlaceSearchResult> result = new ArrayList<>();
        for (JsonNode feature : features) {
            JsonNode attributes = feature.path("properties");
            JsonNode coordinates = feature.path("geometry").path("coordinates");
            if (!country.equalsIgnoreCase(attributes.path("countrycode").asString(""))
                    || !coordinates.isArray() || coordinates.size() < 2
                    || !coordinates.get(0).isNumber() || !coordinates.get(1).isNumber()) continue;
            String name = clean(attributes.path("name").asString(""), 200);
            if (name.isEmpty()) continue;
            String detail = clean(String.join(", ", List.of(
                    attributes.path("city").asString(""), attributes.path("state").asString(""),
                    attributes.path("country").asString(""))
                    .stream().filter(part -> !part.isBlank() && !part.equalsIgnoreCase(name)).toList()), 500);
            double latitude = coordinates.get(1).asDouble();
            double longitude = coordinates.get(0).asDouble();
            if (!validCoordinates(latitude, longitude)) continue;
            result.add(new PlaceSearchResult(name, detail, latitude, longitude));
        }
        return result;
    }

    private List<PlaceSearchResult> searchNominatim(String query, String country) {
        synchronized (rateLock) {
            long wait = 1100 - (System.currentTimeMillis() - lastFallbackCall);
            if (wait > 0) {
                try { Thread.sleep(wait); }
                catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("Place lookup interrupted", exception);
                }
            }
            lastFallbackCall = System.currentTimeMillis();
        }
        JsonNode response = nominatim.get().uri(builder -> builder.path("/search")
                .queryParam("q", "{query}")
                .queryParam("format", "jsonv2")
                .queryParam("addressdetails", 1)
                .queryParam("countrycodes", country)
                .queryParam("limit", Math.min(properties.maxResults(), 10))
                .build(query)).retrieve().body(JsonNode.class);
        if (response == null || !response.isArray()) throw new IllegalStateException("Invalid Nominatim response");
        List<PlaceSearchResult> result = new ArrayList<>();
        for (JsonNode place : response) {
            String resultCountry = place.path("address").path("country_code").asString("");
            if (!resultCountry.isBlank() && !country.equalsIgnoreCase(resultCountry)) continue;
            String name = clean(place.path("name").asString(""), 200);
            if (name.isEmpty()) name = clean(place.path("display_name").asString("").split(",", 2)[0], 200);
            if (name.isEmpty()) continue;
            try {
                double latitude = Double.parseDouble(place.path("lat").asString());
                double longitude = Double.parseDouble(place.path("lon").asString());
                if (!validCoordinates(latitude, longitude)) continue;
                result.add(new PlaceSearchResult(name, clean(place.path("display_name").asString(""), 500), latitude, longitude));
            } catch (NumberFormatException ignored) {
                // Skip an individual malformed suggestion.
            }
        }
        return result;
    }

    private JournalDayException unavailable() {
        return new JournalDayException(HttpStatus.SERVICE_UNAVAILABLE, "Location search is temporarily unavailable.");
    }

    private String clean(String value, int limit) {
        String text = value.replaceAll("[\\p{Cntrl}]", " ").strip();
        return text.length() <= limit ? text : text.substring(0, limit).strip();
    }

    private boolean validCoordinates(double latitude, double longitude) {
        return Double.isFinite(latitude) && Double.isFinite(longitude)
                && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
    }

    private String failureSummary(RuntimeException failure) {
        if (failure instanceof RestClientResponseException response) {
            return "HTTP " + response.getStatusCode().value();
        }
        return failure.getClass().getSimpleName();
    }
}
