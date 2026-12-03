package services.applicationapi.calendar.service;

import java.time.Clock;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.configurations.CalendarReminderProperties;
import services.applicationapi.calendar.model.DueCalendarReminder;
import services.applicationapi.calendar.repository.CalendarReminderRepository;
import services.applicationapi.calendar.repository.CalendarEmailOutboxRepository;
import services.applicationapi.notifications.model.NotificationDraft;
import services.applicationapi.notifications.service.NotificationInboxWriter;

@Service
public class CalendarReminderDispatcherImpl implements CalendarReminderDispatcher {

    private static final Logger log = LoggerFactory.getLogger(CalendarReminderDispatcherImpl.class);

    private final CalendarReminderRepository repository;
    private final NotificationInboxWriter inboxWriter;
    private final CalendarEmailOutboxRepository emailOutbox;
    private final CalendarReminderProperties properties;
    private final Clock clock;

    public CalendarReminderDispatcherImpl(CalendarReminderRepository repository, NotificationInboxWriter inboxWriter,
            CalendarEmailOutboxRepository emailOutbox, CalendarReminderProperties properties,
            @Qualifier("calendarClock") Clock clock) {
        this.repository = repository;
        this.inboxWriter = inboxWriter;
        this.emailOutbox = emailOutbox;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    @Transactional
    @Scheduled(fixedDelayString = "${app.calendar.reminders.poll-interval}")
    public void dispatchDue() {
        Instant now = clock.instant();
        try {
            for (DueCalendarReminder reminder : repository.lockDue(now, properties.batchSize())) {
                if (!reminder.startsAt().isAfter(now)) {
                    repository.markProcessed(reminder.id(), now, false);
                    continue;
                }

                String eventId = reminder.source() + ":" + reminder.sourceActivityId() + ":"
                        + reminder.startsAt() + ":" + reminder.offsetSeconds();
                if (reminder.sendInApp()) {
                    inboxWriter.publish(new NotificationDraft(reminder.userId(), "calendar", eventId,
                            "CALENDAR", reminder.title(), "Your activity is coming up. Tap to view it.", reminder.target()));
                }
                if (reminder.sendEmail()) {
                    emailOutbox.enqueue(reminder);
                }
                repository.markProcessed(reminder.id(), now, true);
                log.info("Published calendar reminder {} for user {}", reminder.id(), reminder.userId());
            }
        } catch (RuntimeException exception) {
            log.error("Calendar reminder dispatch failed; pending schedules will be retried", exception);
            throw exception;
        }
    }
}
