package services.applicationapi.calendar.repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import services.applicationapi.calendar.model.DueCalendarReminder;
import services.applicationapi.calendar.model.PendingCalendarEmail;

public interface CalendarEmailOutboxRepository {

    void enqueue(DueCalendarReminder reminder);

    void synchronizePending(UUID userId, String source, String sourceActivityId,
            Instant startsAt, String title, boolean emailEnabled, Instant now);

    List<PendingCalendarEmail> lockDue(Instant now, int limit);

    void markSent(UUID id, Instant now);

    void retry(UUID id, Instant nextAttemptAt);

    void fail(UUID id, Instant now);
}
