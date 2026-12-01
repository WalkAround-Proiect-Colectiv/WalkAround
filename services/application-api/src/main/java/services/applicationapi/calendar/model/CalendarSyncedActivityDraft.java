package services.applicationapi.calendar.model;

import java.time.Instant;
import java.util.UUID;

/** Stable identity and visible details supplied by a feature that owns a dated activity. */
public record CalendarSyncedActivityDraft(
        UUID userId,
        String source,
        String sourceActivityId,
        String title,
        String description,
        String location,
        Instant startsAt,
        Instant endsAt,
        boolean allDay
) {
}
