package services.applicationapi.locationsearchhistory.dto;

import java.time.Instant;
import java.util.UUID;

public record LocationSearchEntry(UUID id, String query, Instant searchedAt) {
}
