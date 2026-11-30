package services.routingservice.transit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import services.routingservice.transit.configuration.TransitProperties;
import services.routingservice.transit.dto.TransitJourney;
import services.routingservice.transit.dto.TransitLeg;
import services.routingservice.transit.dto.TransitPoint;
import services.routingservice.transit.exception.TransitUnavailableException;
import services.routingservice.transit.model.TransitMode;
import services.routingservice.transit.provider.TransitousProvider;

/** The answers are hand-written in the shape Transitous uses, so no operator's data is copied here. */
class TransitousProviderTest {

    private static final TransitPoint A = new TransitPoint(46.757, 23.557);
    private static final TransitPoint B = new TransitPoint(46.784, 23.586);
    private static final Instant NOW = Instant.parse("2026-12-02T08:00:00Z");
    private static final String WALK = """
            {"mode":"WALK","from":{"name":"START"},"to":{"name":"Piața Test"},"startTime":"2026-12-02T08:01:00Z",
             "endTime":"2026-12-02T08:05:00Z","duration":240,"distance":300.6,"legGeometry":{"points":"abc","precision":6}}""";

    private MockRestServiceServer server;
    private TransitousProvider provider;

    @BeforeEach
    void setup() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        provider = new TransitousProvider(builder, new TransitProperties(URI.create("https://transit.test"),
                "App/1.0 (https://contact.test)", Duration.ofSeconds(5), Duration.ofMinutes(1), 700, Set.of()));
    }

    private static String ride(String mode, String extra) {
        return """
                {"mode":"%s","from":{"name":"Piața Test"},"to":{"name":"END"},"startTime":"2026-12-02T08:05:00Z",
                 "endTime":"2026-12-02T08:20:00Z","duration":900,"routeShortName":"101","headsign":"Gară",
                 "routeColor":"d24cae","agencyName":"Operator","agencyUrl":"https://operator.test/",
                 "intermediateStops":[{},{}],"legGeometry":{"points":"xyz","precision":5}%s}""".formatted(mode, extra);
    }

    private static String journey(String... legs) {
        return """
                {"startTime":"2026-12-02T08:01:00Z","endTime":"2026-12-02T08:20:00Z","duration":1140,"transfers":0,
                 "legs":[%s]}""".formatted(String.join(",", legs));
    }

    private List<TransitJourney> search(Set<TransitMode> modes, String... journeys) {
        server.expect(requestTo(Matchers.startsWith("https://transit.test/api/v5/plan")))
                .andRespond(withSuccess("{\"itineraries\":[" + String.join(",", journeys) + "]}", MediaType.APPLICATION_JSON));
        return provider.search(A, B, modes, NOW);
    }

    @Test
    void identifiesTheAppAndAsksOnlyForTheChosenVehicles() {
        server.expect(requestTo(Matchers.startsWith("https://transit.test/api/v5/plan")))
                .andExpect(header("User-Agent", "App/1.0 (https://contact.test)"))
                .andExpect(queryParam("fromPlace", "46.757,23.557"))
                .andExpect(queryParam("toPlace", "46.784,23.586"))
                .andExpect(queryParam("time", "2026-12-02T08:00:00Z"))
                .andExpect(queryParam("transitModes", "BUS,SUBWAY"))
                .andRespond(withSuccess("{\"itineraries\":[]}", MediaType.APPLICATION_JSON));
        assertThat(provider.search(A, B, Set.of(TransitMode.SUBWAY, TransitMode.BUS), NOW)).isEmpty();
        server.verify();
    }

    @Test
    void askingForTrainsDoesNotAskForTheMetro() {
        server.expect(queryParam("transitModes",
                        "HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_RAIL,SUBURBAN"))
                .andRespond(withSuccess("{\"itineraries\":[]}", MediaType.APPLICATION_JSON));
        provider.search(A, B, Set.of(TransitMode.TRAIN), NOW);
        server.verify();
    }

    @Test
    void readsWalkingAndRidingParts() {
        TransitJourney journey = search(Set.of(TransitMode.TRAM), journey(WALK, ride("TRAM", ""))).getFirst();
        assertThat(journey.departure()).isEqualTo(Instant.parse("2026-12-02T08:01:00Z"));
        assertThat(journey.durationSeconds()).isEqualTo(1140);
        assertThat(journey.legs()).containsExactly(
                new TransitLeg(null, null, null, null, null, "Piața Test", Instant.parse("2026-12-02T08:01:00Z"),
                        Instant.parse("2026-12-02T08:05:00Z"), 240, 301, 0, null, null, "abc", 6, false),
                new TransitLeg(TransitMode.TRAM, "101", "Gară", "#d24cae", "Piața Test", null,
                        Instant.parse("2026-12-02T08:05:00Z"), Instant.parse("2026-12-02T08:20:00Z"), 900, null, 3,
                        "Operator", "https://operator.test/", "xyz", 5, false));
    }

    @Test
    void dropsJourneysWithOtherVehiclesCancelledRidesOrNoRide() {
        assertThat(search(Set.of(TransitMode.TRAM),
                journey(WALK, ride("BUS", "")),
                journey(WALK, ride("FERRY", "")),
                journey(WALK, ride("TRAM", ",\"cancelled\":true")),
                journey(WALK),
                journey(ride("TRAM", ",\"realTime\":true"))))
                .singleElement().satisfies(journey -> assertThat(journey.legs().getFirst().realTime()).isTrue());
    }

    @Test
    void ignoresUnsafeLinksAndInvalidColors() {
        String leg = ride("BUS", "").replace("https://operator.test/", "javascript:alert(1)").replace("d24cae", "red");
        TransitLeg result = search(Set.of(TransitMode.BUS), journey(leg)).getFirst().legs().getFirst();
        assertThat(result.operatorUrl()).isNull();
        assertThat(result.color()).isNull();
    }

    @Test
    void reportsFailuresWithoutTheCoordinates() {
        server.expect(requestTo(Matchers.anything())).andRespond(withServerError());
        assertThatThrownBy(() -> provider.search(A, B, Set.of(TransitMode.BUS), NOW))
                .isInstanceOf(TransitUnavailableException.class).hasMessageNotContaining("46.757").hasNoCause();
    }

    @Test
    void reportsAnUnexpectedAnswer() {
        server.expect(requestTo(Matchers.anything())).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> provider.search(A, B, Set.of(TransitMode.BUS), NOW))
                .isInstanceOf(TransitUnavailableException.class);
    }
}
