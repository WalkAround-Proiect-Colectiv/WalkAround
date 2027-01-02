package services.applicationapi.events.recommendation;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EventInteractionRecorderImpl implements EventInteractionRecorder {

    private static final Logger log = LoggerFactory.getLogger(EventInteractionRecorderImpl.class);

    private final EventInteractionRepository repository;
    private final EventCategoryClassifier classifier;
    private final Clock clock;

    public EventInteractionRecorderImpl(
            EventInteractionRepository repository,
            EventCategoryClassifier classifier,
            @Qualifier("eventsClock") Clock clock
    ) {
        this.repository = Objects.requireNonNull(repository, "repository must not be null");
        this.classifier = Objects.requireNonNull(classifier, "classifier must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    @Override
    @Transactional
    public void recordSaved(
            UUID userId,
            String eventKey,
            String localityKey,
            String title,
            String description,
            String venueName
    ) {
        saveInteraction(userId, eventKey, localityKey, EventInteractionType.SAVED, title, description, venueName, clock.instant());
    }

    @Override
    @Transactional
    public void recordUnsaved(
            UUID userId,
            String eventKey,
            String localityKey,
            String title,
            String description,
            String venueName
    ) {
        saveInteraction(userId, eventKey, localityKey, EventInteractionType.UNSAVED, title, description, venueName, clock.instant());
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordViewed(
            UUID userId,
            String eventKey,
            String localityKey,
            String title,
            String description,
            String venueName
    ) {
        try {
            Instant now = clock.instant();
            LocalDate utcDay = LocalDate.ofInstant(now, ZoneOffset.UTC);
            Instant dayStart = utcDay.atStartOfDay(ZoneOffset.UTC).toInstant();
            Instant nextDayStart = utcDay.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

            boolean alreadyViewedToday = repository
                    .existsByUserIdAndEventKeyAndInteractionTypeAndOccurredAtGreaterThanEqualAndOccurredAtLessThan(
                            userId,
                            eventKey,
                            EventInteractionType.VIEWED,
                            dayStart,
                            nextDayStart
                    );
            if (alreadyViewedToday) {
                return;
            }
            saveInteraction(userId, eventKey, localityKey, EventInteractionType.VIEWED, title, description, venueName, now);
        } catch (RuntimeException ex) {
            log.warn("Failed to record VIEWED interaction for userId={} eventKey={}: {}",
                    userId, eventKey, ex.getMessage());
        }
    }

    private void saveInteraction(
            UUID userId,
            String eventKey,
            String localityKey,
            EventInteractionType type,
            String title,
            String description,
            String venueName,
            Instant occurredAt
    ) {
        Set<String> categories = classifier.classifyCategories(title, description, venueName);
        String formattedCategories = EventCategoryClassifier.formatCategories(categories);
        repository.save(new EventInteraction(
                userId,
                eventKey,
                localityKey,
                type,
                formattedCategories,
                title,
                occurredAt
        ));
    }
}
