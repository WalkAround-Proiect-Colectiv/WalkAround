package services.applicationapi.calendar.dto;

import java.time.Instant;
import java.util.UUID;
import services.applicationapi.calendar.model.CalendarActivity;
import services.applicationapi.calendar.model.CalendarSyncedActivity;

public record CalendarActivityResponse(
        UUID id,
        String source,
        String title,
        String description,
        Instant startsAt,
        Instant endsAt,
        boolean allDay,
        String location,
        CalendarReminderSettings reminders
) {
    public static CalendarActivityResponse from(CalendarActivity activity) {
        return new CalendarActivityResponse(
                activity.id(), "Personal", activity.title(), activity.description(),
                activity.startsAt(), activity.endsAt(), false, null,
                new CalendarReminderSettings(activity.notifyInApp(), activity.notifyEmail())
        );
    }

    public static CalendarActivityResponse from(CalendarSyncedActivity activity) {
        return new CalendarActivityResponse(
                activity.id(), activity.source(), activity.title(), activity.description(),
                activity.startsAt(), activity.endsAt(), activity.allDay(), activity.location(),
                new CalendarReminderSettings(activity.notifyInApp(), activity.notifyEmail())
        );
    }
}
