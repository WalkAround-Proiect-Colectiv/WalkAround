package services.applicationapi.locationsearchhistory.service;

import java.util.UUID;
import services.applicationapi.locationsearchhistory.dto.LocationSearchHistoryResponse;
import services.applicationapi.locationsearchhistory.dto.RecordLocationSearchRequest;
import services.applicationapi.locationsearchhistory.dto.RecordLocationViewRequest;

public interface LocationSearchHistoryService {

    LocationSearchHistoryResponse history(UUID userId);

    void recordSearch(UUID userId, RecordLocationSearchRequest request);

    void recordView(UUID userId, RecordLocationViewRequest request);

    void clearSearches(UUID userId);

    void clearViews(UUID userId);
}
