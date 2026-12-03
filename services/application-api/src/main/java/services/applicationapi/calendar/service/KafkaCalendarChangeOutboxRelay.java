package services.applicationapi.calendar.service;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.calendar.configurations.CalendarSyncProperties;
import services.applicationapi.calendar.model.PendingCalendarChange;
import services.applicationapi.calendar.repository.CalendarChangeOutboxRepository;
import tools.jackson.databind.ObjectMapper;

@Service
public class KafkaCalendarChangeOutboxRelay implements CalendarChangeOutboxRelay {

    private static final Logger log = LoggerFactory.getLogger(KafkaCalendarChangeOutboxRelay.class);

    private final CalendarChangeOutboxRepository repository;
    private final KafkaTemplate<String, String> kafka;
    private final ObjectMapper mapper;
    private final CalendarSyncProperties properties;

    public KafkaCalendarChangeOutboxRelay(CalendarChangeOutboxRepository repository,
            KafkaTemplate<String, String> kafka, ObjectMapper mapper, CalendarSyncProperties properties) {
        this.repository = repository;
        this.kafka = kafka;
        this.mapper = mapper;
        this.properties = properties;
    }

    @Override
    @Transactional
    @Scheduled(fixedDelayString = "${app.calendar.sync.outbox-poll-ms}")
    public void publishPending() {
        for (int processed = 0; processed < properties.batchSize(); processed++) {
            var pending = repository.lockPending(1);
            if (pending.isEmpty()) return;
            PendingCalendarChange change = pending.getFirst();

            try {
                String payload = mapper.writeValueAsString(new CalendarChangedMessage(
                        "CALENDAR_CHANGED", change.userId(), change.id()));
                kafka.send(properties.topic(), change.userId().toString(), payload)
                        .get(properties.publishTimeout().toMillis(), TimeUnit.MILLISECONDS);
                repository.markPublished(change.id());
                log.debug("Published calendar change {} for user {}", change.id(), change.userId());
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                defer(change);
                return;
            } catch (ExecutionException | TimeoutException | RuntimeException exception) {
                log.warn("Could not publish calendar change {} (attempt {}): {}",
                        change.id(), change.attempts() + 1, exception.getClass().getSimpleName());
                defer(change);
            }
        }
    }

    private void defer(PendingCalendarChange change) {
        long seconds = Math.min(properties.retryMaxDelay().toSeconds(),
                1L << Math.min(change.attempts(), 30));
        repository.defer(change.id(), Instant.now().plusSeconds(Math.max(1, seconds)));
    }

    private record CalendarChangedMessage(String type, UUID userId, UUID changeId) {
    }
}
