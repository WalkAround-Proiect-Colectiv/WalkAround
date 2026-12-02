package services.applicationapi.calendar.service;

import java.util.UUID;
import services.applicationapi.calendar.model.CalendarSyncedActivityDraft;

/** Feature-facing API. Call within the transaction that changes the owning resource. */
public interface CalendarActivitySync {

    void upsert(CalendarSyncedActivityDraft activity);

    void remove(UUID userId, String source, String sourceActivityId);
}
