package services.applicationapi.events.dto;

import java.time.Instant;
import java.util.UUID;

/** A saved event's exact calendar destination, if its activity has been synchronized. */
public record InterestStateDto(UUID calendarActivityId, Instant calendarStartsAt) {
}
