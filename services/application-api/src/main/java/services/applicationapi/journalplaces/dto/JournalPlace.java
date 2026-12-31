package services.applicationapi.journalplaces.dto;

import java.time.Instant;
import java.util.UUID;

/** A place saved in a journal trip. */
public record JournalPlace(UUID id, String poiId, String name, String type, String address,
                           double latitude, double longitude, Instant createdAt) {
}
