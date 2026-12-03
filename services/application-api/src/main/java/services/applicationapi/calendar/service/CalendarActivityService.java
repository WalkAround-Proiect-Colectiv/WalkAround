package services.applicationapi.calendar.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import services.applicationapi.calendar.dto.CalendarActivityResponse;
import services.applicationapi.calendar.dto.CalendarReminderSettings;
import services.applicationapi.calendar.dto.CreateCalendarActivityRequest;

public interface CalendarActivityService {
    CalendarActivityResponse create(UUID userId, CreateCalendarActivityRequest request);

    List<CalendarActivityResponse> list(UUID userId, Instant from, Instant until);

    CalendarActivityResponse updateReminders(UUID userId, UUID id, CalendarReminderSettings settings);
}
