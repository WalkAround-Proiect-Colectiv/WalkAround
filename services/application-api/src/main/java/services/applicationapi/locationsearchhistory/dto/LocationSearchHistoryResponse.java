package services.applicationapi.locationsearchhistory.dto;

import java.util.List;

public record LocationSearchHistoryResponse(List<LocationSearchEntry> searches, List<LocationViewEntry> views) {
}
