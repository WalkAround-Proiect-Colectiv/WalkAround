package services.applicationapi.calendar.service;

import java.util.Optional;
import java.util.UUID;
import services.applicationapi.calendar.model.CalendarSyncedActivity;

/** Resolves a feature-owned activity for its authenticated owner. */
public interface CalendarActivityLookup {

    Optional<CalendarSyncedActivity> find(UUID userId, String source, String sourceActivityId);
}
