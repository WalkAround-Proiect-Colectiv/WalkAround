package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class EventInteractionRecorderTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final String EVENT_KEY = "event-123";
    private static final String LOCALITY_KEY = "RO/cluj/cluj-napoca";

    private EventInteractionRepository repository;
    private MutableClock clock;
    private EventInteractionRecorderImpl recorder;

    @BeforeEach
    void setUp() {
        repository = mock(EventInteractionRepository.class);
        clock = new MutableClock(Instant.parse("2026-12-28T10:00:00Z"));
        recorder = new EventInteractionRecorderImpl(repository, new EventCategoryClassifier(), clock);
    }

    @Test
    void recordViewedDeduplicatesWithinUtcDayAndAllowsNextDay() {
        Instant dayStart = Instant.parse("2026-12-28T00:00:00Z");
        Instant nextDayStart = Instant.parse("2026-12-29T00:00:00Z");

        when(repository.existsByUserIdAndEventKeyAndInteractionTypeAndOccurredAtGreaterThanEqualAndOccurredAtLessThan(
                USER_ID, EVENT_KEY, EventInteractionType.VIEWED, dayStart, nextDayStart))
                .thenReturn(false)
                .thenReturn(true);

        recorder.recordViewed(USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Night", "Live music", "Form Space");
        recorder.recordViewed(USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Night", "Live music", "Form Space");

        verify(repository, times(1)).save(any(EventInteraction.class));

        clock.advance(Duration.ofHours(15));
        Instant day2Start = Instant.parse("2026-12-29T00:00:00Z");
        Instant day3Start = Instant.parse("2026-12-30T00:00:00Z");
        when(repository.existsByUserIdAndEventKeyAndInteractionTypeAndOccurredAtGreaterThanEqualAndOccurredAtLessThan(
                USER_ID, EVENT_KEY, EventInteractionType.VIEWED, day2Start, day3Start))
                .thenReturn(false);

        recorder.recordViewed(USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Night", "Live music", "Form Space");

        verify(repository, times(2)).save(any(EventInteraction.class));
    }

    @Test
    void recordSavedAndUnsavedPersistClassifiedCategoriesAndTruncateLongTitle() {
        String longTitle = "Jazz Concert " + "A".repeat(320);

        recorder.recordSaved(USER_ID, EVENT_KEY, LOCALITY_KEY, longTitle, "Wine tasting", "Club");
        recorder.recordUnsaved(USER_ID, EVENT_KEY, LOCALITY_KEY, longTitle, "Wine tasting", "Club");

        ArgumentCaptor<EventInteraction> captor = ArgumentCaptor.forClass(EventInteraction.class);
        verify(repository, times(2)).save(captor.capture());

        EventInteraction saved = captor.getAllValues().get(0);
        assertThat(saved.getInteractionType()).isEqualTo(EventInteractionType.SAVED);
        assertThat(saved.getTitle()).hasSize(300);
        assertThat(saved.getCategories()).contains("cultural_events.concerts", "cultural_events.food");
        assertThat(saved.getOccurredAt()).isEqualTo(Instant.parse("2026-12-28T10:00:00Z"));

        EventInteraction unsaved = captor.getAllValues().get(1);
        assertThat(unsaved.getInteractionType()).isEqualTo(EventInteractionType.UNSAVED);
    }

    @Test
    void recordViewedSwallowsRepositoryFailures() {
        when(repository.existsByUserIdAndEventKeyAndInteractionTypeAndOccurredAtGreaterThanEqualAndOccurredAtLessThan(
                eq(USER_ID), eq(EVENT_KEY), eq(EventInteractionType.VIEWED), any(), any()))
                .thenThrow(new RuntimeException("DB unavailable"));

        assertThatCode(() -> recorder.recordViewed(
                USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Night", null, null))
                .doesNotThrowAnyException();

        verify(repository, never()).save(any());
    }

    private static final class MutableClock extends Clock {

        private final AtomicReference<Instant> current;

        private MutableClock(Instant initial) {
            this.current = new AtomicReference<>(initial);
        }

        private void advance(Duration duration) {
            current.updateAndGet(instant -> instant.plus(duration));
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current.get();
        }
    }
}
