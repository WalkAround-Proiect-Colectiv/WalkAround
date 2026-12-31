package services.applicationapi.journalplaces.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import services.applicationapi.journalplaces.configuration.JournalPlacesProperties;
import services.applicationapi.journalplaces.dto.AddJournalPlaceRequest;
import services.applicationapi.journalplaces.dto.JournalPlace;
import services.applicationapi.journalplaces.dto.PlaceSuggestion;
import services.applicationapi.journalplaces.repository.JournalPlaceRepository;
import services.applicationapi.journalplaces.repository.JournalPlaceRepository.Trip;
import services.applicationapi.journalplaces.repository.MapPlaceRepository;
import services.applicationapi.journalplaces.repository.MapPlaceRepository.MapPlace;

/**
 * Searches, adds, lists and removes the places of a private journal trip. Only places drawn on the application
 * map can be found or added, so every saved place can be opened there.
 */
@Service
public class JournalPlacesService {

    private static final Logger log = LoggerFactory.getLogger(JournalPlacesService.class);
    private static final String SUPPORTED_COUNTRY = "RO";
    private static final int QUERY_MIN_LENGTH = 2;
    private static final int QUERY_MAX_LENGTH = 120;
    private static final int ADDRESS_MAX_LENGTH = 300;

    /** {@code created} is false when the place was already in the trip. */
    public record AddResult(JournalPlace place, boolean created) {
    }

    private final JournalPlaceRepository places;
    private final MapPlaceRepository map;
    private final PlaceTextSearch textSearch;
    private final JournalPlacesProperties properties;
    private final TransactionTemplate transactions;

    public JournalPlacesService(JournalPlaceRepository places, MapPlaceRepository map, PlaceTextSearch textSearch,
                                JournalPlacesProperties properties, TransactionTemplate transactions) {
        this.places = places;
        this.map = map;
        this.textSearch = textSearch;
        this.properties = properties;
        this.transactions = transactions;
    }

    public List<JournalPlace> list(UUID ownerId, UUID tripId) {
        places.findTrip(ownerId, tripId).orElseThrow(JournalPlacesService::tripNotFound);
        return places.list(ownerId, tripId);
    }

    public List<PlaceSuggestion> search(UUID ownerId, UUID tripId, String query) {
        Trip trip = places.findTrip(ownerId, tripId).orElseThrow(JournalPlacesService::tripNotFound);
        requireSupportedCountry(trip);
        String text = query == null ? "" : query.strip();
        if (text.length() < QUERY_MIN_LENGTH || text.length() > QUERY_MAX_LENGTH || hasControlCharacters(text)) {
            throw new JournalPlacesException(HttpStatus.BAD_REQUEST, "Search text must contain 2 to 120 valid characters.");
        }

        List<PlaceTextSearch.Match> matches;
        try {
            matches = textSearch.search(text, trip.destinationCity());
        } catch (RuntimeException exception) {
            log.warn("Journal place search failed: {}", exception.getClass().getSimpleName());
            throw unavailable(exception);
        }
        Map<PoiId, MapPlace> onMap = findOnMap(matches.stream().map(PlaceTextSearch.Match::id).toList());
        return matches.stream()
                .filter(match -> onMap.containsKey(match.id()))
                .limit(properties.maxResults())
                .map(match -> suggestion(onMap.get(match.id()), match.address()))
                .toList();
    }

    public AddResult add(UUID ownerId, UUID tripId, AddJournalPlaceRequest request) {
        PoiId poiId = PoiId.parse(request == null ? null : request.poiId())
                .orElseThrow(() -> new JournalPlacesException(HttpStatus.BAD_REQUEST, "Choose a place from the search results."));
        String address = address(request.address());
        requireSupportedCountry(places.findTrip(ownerId, tripId).orElseThrow(JournalPlacesService::tripNotFound));
        // Read before the transaction, so a slow map database does not hold the trip lock.
        MapPlace place = findOnMap(List.of(poiId)).get(poiId);
        if (place == null) {
            throw new JournalPlacesException(HttpStatus.BAD_REQUEST, "This place is not on the map.");
        }

        return transactions.execute(status -> {
            requireSupportedCountry(places.lockTrip(ownerId, tripId).orElseThrow(JournalPlacesService::tripNotFound));
            var existing = places.findByPoi(tripId, poiId.toString());
            if (existing.isPresent()) return new AddResult(existing.get(), false);
            if (places.count(tripId) >= properties.maxPerTrip()) {
                throw new JournalPlacesException(HttpStatus.CONFLICT,
                        "A trip can have up to " + properties.maxPerTrip() + " places. Remove one to add another.");
            }
            places.insert(UUID.randomUUID(), tripId, place, address);
            return new AddResult(places.findByPoi(tripId, poiId.toString()).orElseThrow(), true);
        });
    }

    public void remove(UUID ownerId, UUID tripId, UUID placeId) {
        if (!places.delete(ownerId, tripId, placeId)) {
            throw new JournalPlacesException(HttpStatus.NOT_FOUND, "This place is no longer in the trip.");
        }
    }

    private Map<PoiId, MapPlace> findOnMap(List<PoiId> ids) {
        try {
            return map.findVisitable(ids);
        } catch (DataAccessException exception) {
            log.warn("Map database unavailable for journal places (check POI_DATABASE_URL): {}",
                    exception.getClass().getSimpleName());
            throw unavailable(exception);
        }
    }

    private static PlaceSuggestion suggestion(MapPlace place, String address) {
        return new PlaceSuggestion(place.id().toString(), place.name(), place.type(), address,
                place.latitude(), place.longitude());
    }

    private static void requireSupportedCountry(Trip trip) {
        if (!SUPPORTED_COUNTRY.equalsIgnoreCase(trip.countryCode())) {
            throw new JournalPlacesException(HttpStatus.CONFLICT, "Places can be added only to trips in Romania.");
        }
    }

    private static String address(String value) {
        if (value == null || value.isBlank()) return null;
        String text = value.strip();
        if (text.length() > ADDRESS_MAX_LENGTH || hasControlCharacters(text)) {
            throw new JournalPlacesException(HttpStatus.BAD_REQUEST, "The place address is not valid.");
        }
        return text;
    }

    private static boolean hasControlCharacters(String text) {
        return text.codePoints().anyMatch(Character::isISOControl);
    }

    private static JournalPlacesException tripNotFound() {
        return new JournalPlacesException(HttpStatus.NOT_FOUND, "Journal trip not found.");
    }

    private static JournalPlacesException unavailable(RuntimeException cause) {
        return new JournalPlacesException(HttpStatus.SERVICE_UNAVAILABLE,
                "Place search is temporarily unavailable. Please try again.", cause);
    }
}
