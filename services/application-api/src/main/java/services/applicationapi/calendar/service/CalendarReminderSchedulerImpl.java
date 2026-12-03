package services.applicationapi.calendar.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.configurations.CalendarReminderProperties;
import services.applicationapi.calendar.model.CalendarReminderDraft;
import services.applicationapi.calendar.repository.CalendarReminderRepository;
import services.applicationapi.calendar.repository.CalendarEmailOutboxRepository;

@Service
public class CalendarReminderSchedulerImpl implements CalendarReminderScheduler {

    private static final Logger log = LoggerFactory.getLogger(CalendarReminderSchedulerImpl.class);

    private final CalendarReminderRepository repository;
    private final CalendarEmailOutboxRepository emailOutbox;
    private final CalendarReminderProperties properties;
    private final Clock clock;

    public CalendarReminderSchedulerImpl(CalendarReminderRepository repository, CalendarEmailOutboxRepository emailOutbox,
            CalendarReminderProperties properties, @Qualifier("calendarClock") Clock clock) {
        this.repository = repository;
        this.emailOutbox = emailOutbox;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void synchronize(CalendarReminderDraft draft, boolean inApp, boolean email) {
        if (draft == null || draft.userId() == null || draft.source() == null
                || !draft.source().matches("[A-Za-z][A-Za-z0-9_.-]{0,31}")
                || draft.sourceActivityId() == null || draft.sourceActivityId().isBlank()
                || draft.sourceActivityId().length() > 80
                || draft.sourceActivityId().chars().anyMatch(c -> c < 32)
                || draft.title() == null || draft.title().isBlank() || draft.title().length() > 160
                || draft.title().chars().anyMatch(c -> c < 32)
                || draft.startsAt() == null || draft.target() == null
                || draft.target().key() == null
                || !draft.target().key().matches("[A-Za-z][A-Za-z0-9_.-]{0,63}")
                || draft.target().params() == null || draft.target().params().size() > 10
                || draft.target().params().entrySet().stream().anyMatch(this::invalidTargetParam)) {
            throw new InvalidCalendarActivityException("Invalid calendar reminder details");
        }

        Instant now = clock.instant();
        emailOutbox.synchronizePending(draft.userId(), draft.source(), draft.sourceActivityId(),
                draft.startsAt(), draft.title(), email, now);
        repository.removePending(draft.userId(), draft.source(), draft.sourceActivityId());
        if ((!inApp && !email) || !draft.startsAt().isAfter(now)) return;

        boolean scheduledFuture = false;
        Duration nearestPassed = null;
        for (Duration offset : properties.offsets()) {
            Instant due = draft.startsAt().minus(offset);
            if (due.isAfter(now)) {
                repository.insert(draft, offset.getSeconds(), due, inApp, email);
                scheduledFuture = true;
            } else if (nearestPassed == null || offset.compareTo(nearestPassed) < 0) {
                nearestPassed = offset;
            }
        }
        if (!scheduledFuture && nearestPassed != null) {
            repository.insert(draft, nearestPassed.getSeconds(), now, inApp, email);
        }
        log.debug("Synchronized calendar reminders for source {} activity {}", draft.source(), draft.sourceActivityId());
    }

    private boolean invalidTargetParam(Map.Entry<String, String> param) {
        return param.getKey() == null || !param.getKey().matches("[A-Za-z][A-Za-z0-9_]{0,39}")
                || param.getValue() == null || param.getValue().length() > 200
                || param.getValue().chars().anyMatch(c -> c < 32);
    }
}
