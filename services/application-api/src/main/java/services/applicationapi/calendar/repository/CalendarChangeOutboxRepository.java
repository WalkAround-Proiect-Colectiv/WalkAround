package services.applicationapi.calendar.repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import services.applicationapi.calendar.model.PendingCalendarChange;

public interface CalendarChangeOutboxRepository {

    void append(UUID userId);

    List<PendingCalendarChange> lockPending(int limit);

    void markPublished(UUID id);

    void defer(UUID id, Instant nextAttemptAt);
}
