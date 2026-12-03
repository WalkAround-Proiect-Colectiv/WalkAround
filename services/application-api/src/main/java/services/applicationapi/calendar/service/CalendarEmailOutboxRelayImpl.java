package services.applicationapi.calendar.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.configurations.CalendarMailProperties;
import services.applicationapi.calendar.model.PendingCalendarEmail;
import services.applicationapi.calendar.repository.CalendarEmailOutboxRepository;

@Service
public class CalendarEmailOutboxRelayImpl implements CalendarEmailOutboxRelay {

    private static final Logger log = LoggerFactory.getLogger(CalendarEmailOutboxRelayImpl.class);

    private final CalendarEmailOutboxRepository repository;
    private final CalendarMailSender sender;
    private final CalendarMailProperties properties;
    private final Clock clock;

    public CalendarEmailOutboxRelayImpl(CalendarEmailOutboxRepository repository,
            CalendarMailSender sender, CalendarMailProperties properties, @Qualifier("calendarClock") Clock clock) {
        this.repository = repository;
        this.sender = sender;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    @Transactional
    @Scheduled(fixedDelayString = "${app.calendar.mail.poll-interval}")
    public void deliverPending() {
        Instant now = clock.instant();
        for (PendingCalendarEmail email : repository.lockDue(now, properties.batchSize())) {
            try {
                switch (sender.send(email)) {
                    case SENT -> {
                        repository.markSent(email.id(), now);
                        log.info("Sent calendar email {} for user {}", email.id(), email.userId());
                    }
                    case REJECTED -> repository.fail(email.id(), now);
                    case RETRY -> {
                        long delaySeconds = Math.min(3600, 60L << Math.min(email.attempts(), 6));
                        repository.retry(email.id(), now.plus(Duration.ofSeconds(delaySeconds)));
                    }
                }
            } catch (RuntimeException exception) {
                log.error("Calendar email {} could not be processed; it will be retried", email.id(), exception);
            }
        }
    }
}
