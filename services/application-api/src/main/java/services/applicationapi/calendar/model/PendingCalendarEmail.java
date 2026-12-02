package services.applicationapi.calendar.model;

import java.time.Instant;
import java.util.UUID;

public record PendingCalendarEmail(UUID id, UUID userId, String title, Instant startsAt,
        long offsetSeconds, int attempts, String recipientEmail) {
}
