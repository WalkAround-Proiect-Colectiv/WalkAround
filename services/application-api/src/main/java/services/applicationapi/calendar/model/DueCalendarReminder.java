package services.applicationapi.calendar.model;

import java.time.Instant;
import java.util.UUID;
import services.applicationapi.notifications.model.NotificationTarget;

public record DueCalendarReminder(
        UUID id,
        UUID userId,
        String source,
        String sourceActivityId,
        String title,
        Instant startsAt,
        long offsetSeconds,
        NotificationTarget target,
        boolean sendInApp,
        boolean sendEmail
) {
}
