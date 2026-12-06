package services.applicationapi.locationsearchhistory.repository;

import java.util.List;
import java.util.UUID;
import services.applicationapi.locationsearchhistory.dto.LocationSearchEntry;
import services.applicationapi.locationsearchhistory.dto.LocationViewEntry;

public interface LocationSearchHistoryRepository {

    void upsertSearch(UUID userId, String query, String queryKey);

    void upsertView(UUID userId, String name, String detail, double latitude, double longitude);

    void trimSearches(UUID userId, int keep);

    void trimViews(UUID userId, int keep);

    List<LocationSearchEntry> findRecentSearches(UUID userId, int limit);

    List<LocationViewEntry> findRecentViews(UUID userId, int limit);

    void deleteSearches(UUID userId);

    void deleteViews(UUID userId);
}
