package services.applicationapi.calendar.dto;

import java.time.Instant;
import java.util.UUID;
import services.applicationapi.calendar.model.CalendarActivity;

public record CalendarActivityResponse(
        UUID id,
        String source,
        String title,
        String description,
        Instant startsAt,
        Instant endsAt,
        CalendarReminderSettings reminders
) {
    public static CalendarActivityResponse from(CalendarActivity activity) {
        return new CalendarActivityResponse(
                activity.id(), "Personal", activity.title(), activity.description(),
                activity.startsAt(), activity.endsAt(),
                new CalendarReminderSettings(activity.notifyInApp(), activity.notifyEmail())
        );
    }
}
