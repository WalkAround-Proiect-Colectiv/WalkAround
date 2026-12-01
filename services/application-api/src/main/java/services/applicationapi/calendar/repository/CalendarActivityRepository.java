package services.applicationapi.calendar.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import services.applicationapi.calendar.model.CalendarActivity;

public interface CalendarActivityRepository {
    CalendarActivity insert(CalendarActivity activity);

    List<CalendarActivity> findOverlapping(UUID userId, Instant from, Instant until);

    Optional<CalendarActivity> updateReminders(UUID userId, UUID id, boolean inApp, boolean email);
}
