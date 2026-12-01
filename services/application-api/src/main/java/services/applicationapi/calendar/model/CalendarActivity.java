package services.applicationapi.calendar.model;

import java.time.Instant;
import java.util.UUID;

public record CalendarActivity(
        UUID id,
        UUID userId,
        String title,
        String description,
        Instant startsAt,
        Instant endsAt,
        boolean notifyInApp,
        boolean notifyEmail
) {
}
