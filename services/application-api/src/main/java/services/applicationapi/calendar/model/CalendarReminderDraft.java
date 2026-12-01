package services.applicationapi.calendar.model;

import java.time.Instant;
import java.util.UUID;
import services.applicationapi.notifications.model.NotificationTarget;

/** A stable activity identity and inbox destination supplied by any calendar source. */
public record CalendarReminderDraft(
        UUID userId,
        String source,
        String sourceActivityId,
        String title,
        Instant startsAt,
        NotificationTarget target
) {
}
