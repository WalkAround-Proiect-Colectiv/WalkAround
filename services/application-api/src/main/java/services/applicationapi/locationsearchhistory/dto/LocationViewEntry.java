package services.applicationapi.locationsearchhistory.dto;

import java.time.Instant;
import java.util.UUID;

public record LocationViewEntry(
        UUID id,
        String name,
        String detail,
        double latitude,
        double longitude,
        Instant viewedAt
) {
}
