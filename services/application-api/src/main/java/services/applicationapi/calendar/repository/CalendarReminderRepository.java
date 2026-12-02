package services.applicationapi.calendar.repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import services.applicationapi.calendar.model.CalendarReminderDraft;
import services.applicationapi.calendar.model.DueCalendarReminder;

public interface CalendarReminderRepository {
    void removePending(UUID userId, String source, String sourceActivityId);

    void insert(CalendarReminderDraft draft, long offsetSeconds, Instant dueAt, boolean inApp, boolean email);

    List<DueCalendarReminder> lockDue(Instant now, int limit);

    void markProcessed(UUID reminderId, Instant now, boolean delivered);
}
