package services.applicationapi.locationsearchhistory.service;

import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.locationsearchhistory.dto.LocationSearchHistoryResponse;
import services.applicationapi.locationsearchhistory.dto.RecordLocationSearchRequest;
import services.applicationapi.locationsearchhistory.dto.RecordLocationViewRequest;
import services.applicationapi.locationsearchhistory.repository.LocationSearchHistoryRepository;

@Service
public class LocationSearchHistoryServiceImpl implements LocationSearchHistoryService {

    public static final int MAX_ENTRIES = 10;
    static final int MAX_QUERY_LENGTH = 200;
    static final int MAX_NAME_LENGTH = 200;
    static final int MAX_DETAIL_LENGTH = 300;
    private static final double COORDINATE_SCALE = 1_000_000d;

    private final LocationSearchHistoryRepository repository;

    public LocationSearchHistoryServiceImpl(LocationSearchHistoryRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(readOnly = true)
    public LocationSearchHistoryResponse history(UUID userId) {
        return new LocationSearchHistoryResponse(
                repository.findRecentSearches(userId, MAX_ENTRIES),
                repository.findRecentViews(userId, MAX_ENTRIES));
    }

    @Override
    @Transactional
    public void recordSearch(UUID userId, RecordLocationSearchRequest request) {
        String query = text(request == null ? null : request.query(), "Search text", MAX_QUERY_LENGTH, true);
        repository.upsertSearch(userId, query, query.toLowerCase(Locale.ROOT));
        repository.trimSearches(userId, MAX_ENTRIES);
    }

    @Override
    @Transactional
    public void recordView(UUID userId, RecordLocationViewRequest request) {
        if (request == null) throw new InvalidLocationSearchHistoryException("Location is required");
        String name = text(request.name(), "Location name", MAX_NAME_LENGTH, true);
        String detail = text(request.detail(), "Location detail", MAX_DETAIL_LENGTH, false);
        double latitude = coordinate(request.latitude(), 90, "Latitude");
        double longitude = coordinate(request.longitude(), 180, "Longitude");
        repository.upsertView(userId, name, detail, latitude, longitude);
        repository.trimViews(userId, MAX_ENTRIES);
    }

    @Override
    @Transactional
    public void clearSearches(UUID userId) {
        repository.deleteSearches(userId);
    }

    @Override
    @Transactional
    public void clearViews(UUID userId) {
        repository.deleteViews(userId);
    }

    private static String text(String value, String label, int maxLength, boolean required) {
        String raw = value == null ? "" : value;
        if (raw.chars().anyMatch(character -> Character.isISOControl(character) && !Character.isWhitespace(character))) {
            throw new InvalidLocationSearchHistoryException(label + " contains invalid characters");
        }
        String normalized = raw.trim().replaceAll("\\s+", " ");
        if (required && normalized.isEmpty()) {
            throw new InvalidLocationSearchHistoryException(label + " is required");
        }
        if (normalized.length() > maxLength) {
            throw new InvalidLocationSearchHistoryException(label + " must be at most " + maxLength + " characters");
        }
        return normalized;
    }

    private static double coordinate(Double value, double limit, String label) {
        if (value == null || !Double.isFinite(value) || value < -limit || value > limit) {
            throw new InvalidLocationSearchHistoryException(label + " must be between -" + (int) limit + " and " + (int) limit);
        }
        return Math.round(value * COORDINATE_SCALE) / COORDINATE_SCALE;
    }
}
