package services.routingservice.transit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import services.routingservice.transit.configuration.TransitProperties;
import services.routingservice.transit.dto.TransitJourney;
import services.routingservice.transit.dto.TransitPoint;
import services.routingservice.transit.dto.TransitRouteRequest;
import services.routingservice.transit.exception.TransitUnavailableException;
import services.routingservice.transit.model.TransitMode;
import services.routingservice.transit.service.TransitRouteService;

class TransitRouteServiceTest {

    private static final TransitPoint A = new TransitPoint(46.757, 23.557);
    private static final TransitPoint B = new TransitPoint(46.784, 23.586);

    private Instant now = Instant.parse("2026-12-02T08:00:30.5Z");
    private Instant departure;
    private int journeys = 1;
    private int searches;
    private Instant searchedTime;

    private final Clock clock = new Clock() {
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    };

    private TransitRouteService service(int dailyLimit, Set<LocalDate> extraHolidays) {
        return new TransitRouteService((start, end, modes, time) -> {
            searches++;
            searchedTime = time;
            Instant leaves = departure != null ? departure : now.plusSeconds(300);
            return Collections.nCopies(journeys, new TransitJourney(leaves, leaves.plusSeconds(600), 600, 0, List.of()));
        }, new TransitProperties(URI.create("https://transit.test"), "App/1.0", Duration.ofSeconds(5),
                Duration.ofMinutes(1), dailyLimit, extraHolidays), clock);
    }

    private static TransitRouteRequest request(TransitMode... modes) {
        return new TransitRouteRequest(A, B, Set.of(modes));
    }

    @Test
    void searchesForNowAndReturnsAtMostThreeJourneys() {
        journeys = 5;
        assertThat(service(700, Set.of()).findRoutes(request(TransitMode.BUS)).journeys()).hasSize(3);
        assertThat(searchedTime).isEqualTo(Instant.parse("2026-12-02T08:00:30Z"));
    }

    @Test
    void reusesAnIdenticalSearchForAMinute() {
        TransitRouteService service = service(700, Set.of());
        service.findRoutes(request(TransitMode.BUS, TransitMode.TRAM));
        now = now.plusSeconds(59);
        service.findRoutes(request(TransitMode.TRAM, TransitMode.BUS));
        assertThat(searches).isEqualTo(1);
        now = now.plusSeconds(1);
        service.findRoutes(request(TransitMode.TRAM, TransitMode.BUS));
        assertThat(searches).isEqualTo(2);
    }

    @Test
    void doesNotReuseASearchForOtherVehiclesOrAJourneyThatLeft() {
        TransitRouteService service = service(700, Set.of());
        departure = now.plusSeconds(10);
        service.findRoutes(request(TransitMode.BUS));
        service.findRoutes(request(TransitMode.TRAM));
        assertThat(searches).isEqualTo(2);
        now = now.plusSeconds(11);
        service.findRoutes(request(TransitMode.BUS));
        assertThat(searches).isEqualTo(3);
    }

    @Test
    void stopsAtTheDailyLimitUntilTheNextDayButStillAnswersFromMemory() {
        TransitRouteService service = service(1, Set.of());
        service.findRoutes(request(TransitMode.BUS));
        service.findRoutes(request(TransitMode.BUS));
        assertThatThrownBy(() -> service.findRoutes(request(TransitMode.TRAM)))
                .isInstanceOf(TransitUnavailableException.class);
        assertThat(searches).isEqualTo(1);
        now = now.plus(Duration.ofDays(1));
        service.findRoutes(request(TransitMode.TRAM));
        assertThat(searches).isEqualTo(2);
    }

    @ParameterizedTest
    @CsvSource({
            "2026-11-30T08:00:00Z, true", "2026-12-01T08:00:00Z, true", "2026-12-02T08:00:00Z, false",
            // 1 December begins and ends at midnight in Bucharest, two hours before UTC.
            "2026-12-01T22:30:00Z, false", "2026-11-29T22:30:00Z, true",
            // Good Friday, Easter, Easter Monday, the Tuesday after, and Pentecost (Orthodox)
            "2026-04-10T08:00:00Z, true", "2026-04-12T08:00:00Z, true", "2026-04-13T08:00:00Z, true",
            "2026-04-14T08:00:00Z, false", "2026-05-31T08:00:00Z, true", "2027-05-02T08:00:00Z, true",
            "2024-05-05T08:00:00Z, true", "2025-04-20T08:00:00Z, true",
            "2026-12-24T08:00:00Z, true"})
    void warnsOnPublicHolidaysAndConfiguredDates(Instant day, boolean expected) {
        now = day;
        assertThat(service(700, Set.of(LocalDate.of(2026, 12, 24))).findRoutes(request(TransitMode.BUS)).holidayWarning())
                .isEqualTo(expected);
    }
}
