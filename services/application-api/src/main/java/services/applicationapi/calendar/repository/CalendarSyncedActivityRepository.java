package services.applicationapi.calendar.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import services.applicationapi.calendar.model.CalendarSyncResult;
import services.applicationapi.calendar.model.CalendarSyncedActivity;
import services.applicationapi.calendar.model.CalendarSyncedActivityDraft;

public interface CalendarSyncedActivityRepository {

    CalendarSyncResult upsert(CalendarSyncedActivityDraft draft);

    Optional<CalendarSyncedActivity> remove(UUID userId, String source, String sourceActivityId);

    Optional<CalendarSyncedActivity> findByIdentity(UUID userId, String source, String sourceActivityId);

    List<CalendarSyncedActivity> findOverlapping(UUID userId, Instant from, Instant until);

    Optional<CalendarSyncedActivity> updateReminders(UUID userId, UUID id, boolean inApp, boolean email);
}
