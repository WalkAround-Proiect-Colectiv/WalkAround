package services.routingservice.transit.provider;

import java.net.URI;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import services.routingservice.transit.configuration.TransitProperties;
import services.routingservice.transit.dto.TransitJourney;
import services.routingservice.transit.dto.TransitLeg;
import services.routingservice.transit.dto.TransitPoint;
import services.routingservice.transit.exception.TransitUnavailableException;
import services.routingservice.transit.model.TransitMode;
import tools.jackson.databind.JsonNode;

/** Reads journeys from Transitous (https://transitous.org), which runs the MOTIS journey planner. */
public class TransitousProvider implements TransitProvider {

    /** MOTIS "RAIL" also contains the metro, so the train kinds are listed one by one. */
    private static final Map<TransitMode, List<String>> MOTIS_MODES = Map.of(
            TransitMode.BUS, List.of("BUS"),
            TransitMode.TRAM, List.of("TRAM"),
            TransitMode.SUBWAY, List.of("SUBWAY"),
            TransitMode.TRAIN, List.of("HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_RAIL", "SUBURBAN"));

    private final RestClient client;

    public TransitousProvider(RestClient.Builder builder, TransitProperties properties) {
        this.client = builder
                .baseUrl(properties.baseUrl().toString())
                .defaultHeader(HttpHeaders.USER_AGENT, properties.userAgent())
                .build();
    }

    @Override
    public List<TransitJourney> search(TransitPoint start, TransitPoint end, Set<TransitMode> modes,
                                       Instant departure) {
        String motisModes = modes.stream().sorted()
                .flatMap(mode -> MOTIS_MODES.get(mode).stream())
                .collect(Collectors.joining(","));
        JsonNode body;
        try {
            body = client.get()
                    .uri(uri -> uri.path("/api/v5/plan")
                            .queryParam("fromPlace", start.lat() + "," + start.lng())
                            .queryParam("toPlace", end.lat() + "," + end.lng())
                            .queryParam("time", departure.toString())
                            .queryParam("transitModes", motisModes)
                            .queryParam("numItineraries", 3)
                            .build())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException exception) {
            // The message would contain the user's coordinates, so only the kind of failure is kept.
            throw new TransitUnavailableException("Transitous request failed: " + exception.getClass().getSimpleName());
        }
        if (body == null || !body.path("itineraries").isArray()) {
            throw new TransitUnavailableException("Transitous returned an unexpected answer");
        }

        List<TransitJourney> journeys = new ArrayList<>();
        for (JsonNode itinerary : body.path("itineraries")) {
            TransitJourney journey = journey(itinerary, modes);
            if (journey != null) journeys.add(journey);
        }
        return List.copyOf(journeys);
    }

    /** Null when the journey is cancelled, incomplete, or uses a vehicle the user did not choose. */
    private TransitJourney journey(JsonNode itinerary, Set<TransitMode> modes) {
        List<TransitLeg> legs = new ArrayList<>();
        boolean rides = false;
        for (JsonNode node : itinerary.path("legs")) {
            TransitLeg leg = leg(node);
            if (leg == null || (leg.mode() != null && !modes.contains(leg.mode()))) return null;
            rides |= leg.mode() != null;
            legs.add(leg);
        }
        Instant departure = instant(itinerary, "startTime");
        Instant arrival = instant(itinerary, "endTime");
        if (!rides || departure == null || arrival == null) return null;
        return new TransitJourney(departure, arrival, itinerary.path("duration").asInt(0),
                itinerary.path("transfers").asInt(0), List.copyOf(legs));
    }

    private TransitLeg leg(JsonNode node) {
        String motisMode = text(node, "mode");
        TransitMode mode = mode(motisMode);
        boolean walking = "WALK".equals(motisMode);
        Instant departure = instant(node, "startTime");
        Instant arrival = instant(node, "endTime");
        String geometry = text(node.path("legGeometry"), "points");
        if ((mode == null && !walking) || departure == null || arrival == null
                || node.path("cancelled").asBoolean(false)) {
            return null;
        }
        String line = text(node, "routeShortName");
        JsonNode distance = node.path("distance");
        return new TransitLeg(mode,
                walking ? null : line != null ? line : text(node, "displayName"),
                text(node, "headsign"), color(text(node, "routeColor")),
                stopName(node.path("from")), stopName(node.path("to")), departure, arrival,
                node.path("duration").asInt(0),
                distance.isNumber() ? (int) Math.round(distance.asDouble()) : null,
                walking ? 0 : node.path("intermediateStops").size() + 1,
                text(node, "agencyName"), webAddress(text(node, "agencyUrl")),
                geometry == null ? "" : geometry, node.path("legGeometry").path("precision").asInt(6),
                node.path("realTime").asBoolean(false));
    }

    private static TransitMode mode(String motisMode) {
        if (motisMode == null) return null;
        // Deprecated name that older servers may still answer with.
        String current = "REGIONAL_FAST_RAIL".equals(motisMode) ? "REGIONAL_RAIL" : motisMode;
        return MOTIS_MODES.entrySet().stream()
                .filter(entry -> entry.getValue().contains(current))
                .map(Map.Entry::getKey).findFirst().orElse(null);
    }

    /** MOTIS names the searched points START and END; those are not stops. */
    private static String stopName(JsonNode place) {
        String name = text(place, "name");
        return "START".equals(name) || "END".equals(name) ? null : name;
    }

    private static String color(String value) {
        return value != null && value.matches("[0-9a-fA-F]{6}") ? "#" + value : null;
    }

    private static String webAddress(String value) {
        if (value == null) return null;
        try {
            URI uri = URI.create(value);
            boolean web = "https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme());
            return web && uri.getHost() != null && uri.getUserInfo() == null ? value : null;
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private static Instant instant(JsonNode node, String field) {
        String value = text(node, field);
        try {
            return value == null ? null : OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException exception) {
            return null;
        }
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isString() && !value.stringValue().isBlank() ? value.stringValue() : null;
    }
}
