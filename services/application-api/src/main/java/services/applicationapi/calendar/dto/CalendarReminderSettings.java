package services.applicationapi.calendar.dto;

import jakarta.validation.constraints.NotNull;

public record CalendarReminderSettings(
        @NotNull Boolean inApp,
        @NotNull Boolean email
) {
}
