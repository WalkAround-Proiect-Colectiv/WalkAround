package services.applicationapi.calendar.model;

import java.time.Instant;
import java.util.UUID;

public record CalendarSyncedActivity(
        UUID id,
        UUID userId,
        String source,
        String sourceActivityId,
        String title,
        String description,
        String location,
        Instant startsAt,
        Instant endsAt,
        boolean allDay,
        boolean notifyInApp,
        boolean notifyEmail
) {
}
