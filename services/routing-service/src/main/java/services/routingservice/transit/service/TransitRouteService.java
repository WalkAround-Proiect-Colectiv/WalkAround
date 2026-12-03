package services.routingservice.transit.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import services.routingservice.transit.configuration.TransitProperties;
import services.routingservice.transit.dto.TransitJourney;
import services.routingservice.transit.dto.TransitPoint;
import services.routingservice.transit.dto.TransitRouteRequest;
import services.routingservice.transit.dto.TransitRouteResponse;
import services.routingservice.transit.exception.TransitUnavailableException;
import services.routingservice.transit.model.TransitMode;
import services.routingservice.transit.provider.TransitProvider;

/** Finds journeys leaving now, and keeps the number of requests to the provider low. */
public class TransitRouteService {

    private static final ZoneId BUCHAREST = ZoneId.of("Europe/Bucharest");
    private static final int MAX_JOURNEYS = 3;

    private record Key(TransitPoint start, TransitPoint end, Set<TransitMode> modes) {}
    private record Cached(Instant expires, List<TransitJourney> journeys) {}

    private final TransitProvider provider;
    private final TransitProperties properties;
    private final Clock clock;
    private final Map<Key, Cached> cache = new HashMap<>();
    private LocalDate countedDay = LocalDate.MIN;
    private int searchesToday;

    public TransitRouteService(TransitProvider provider, TransitProperties properties, Clock clock) {
        this.provider = provider;
        this.properties = properties;
        this.clock = clock;
    }

    public TransitRouteResponse findRoutes(TransitRouteRequest request) {
        Instant now = clock.instant();
        Key key = new Key(request.start(), request.end(), Set.copyOf(request.modes()));
        List<TransitJourney> journeys = cachedOrCountSearch(key, now);
        if (journeys == null) {
            journeys = provider.search(key.start(), key.end(), key.modes(), now.truncatedTo(ChronoUnit.SECONDS))
                    .stream().limit(MAX_JOURNEYS).toList();
            store(key, new Cached(now.plus(properties.cacheTtl()), journeys));
        }
        return new TransitRouteResponse(journeys, journeys.stream()
                .anyMatch(journey -> special(journey.departure()) || special(journey.arrival())));
    }

    /** Null means a new search is needed; it is already counted towards the daily limit. */
    private synchronized List<TransitJourney> cachedOrCountSearch(Key key, Instant now) {
        cache.values().removeIf(entry -> !entry.expires().isAfter(now));
        Cached cached = cache.get(key);
        // A journey that has already left is useless, so it is searched again.
        if (cached != null && cached.journeys().stream().noneMatch(journey -> journey.departure().isBefore(now))) {
            return cached.journeys();
        }
        LocalDate today = LocalDate.ofInstant(now, ZoneOffset.UTC);
        if (!today.equals(countedDay)) {
            countedDay = today;
            searchesToday = 0;
        }
        if (searchesToday >= properties.dailyLimit()) {
            throw new TransitUnavailableException("The daily search limit was reached");
        }
        searchesToday++;
        return null;
    }

    private synchronized void store(Key key, Cached value) {
        cache.put(key, value);
    }

    private boolean special(Instant time) {
        LocalDate date = LocalDate.ofInstant(time, BUCHAREST);
        return RomanianHolidays.isHoliday(date) || properties.extraHolidays().contains(date);
    }
}
