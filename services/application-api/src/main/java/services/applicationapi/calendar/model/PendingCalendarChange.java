package services.applicationapi.calendar.model;

import java.util.UUID;

public record PendingCalendarChange(UUID id, UUID userId, int attempts) {
}
