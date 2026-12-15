package services.applicationapi.journal.service;

import java.util.List;
import java.util.UUID;
import services.applicationapi.placesearch.dto.PlaceSearchResult;

public interface JournalLocationSearch {
    List<PlaceSearchResult> search(UUID owner, UUID tripId, String query);
}
