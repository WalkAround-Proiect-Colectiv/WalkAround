package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.ai.core.RecommendationEngine;
import services.applicationapi.calendar.service.CalendarActivityLookup;
import services.applicationapi.events.configurations.EventsProperties;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventDetails;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.EventSnapshot;
import services.applicationapi.events.repository.EventInterestRepository;
import services.applicationapi.events.service.EventDetailsEnrichmentService;
import services.applicationapi.events.service.EventDetailsEnrichmentService.EnrichmentResult;
import services.applicationapi.events.service.EventDetailsServiceImpl;
import services.applicationapi.events.service.EventInterestService;
import services.applicationapi.events.service.EventsService;
import services.applicationapi.events.service.calendar.EventInterestCalendarSync;
import services.applicationapi.events.service.locality.EventCoordinatesResolver;
import services.applicationapi.user.model.User;
import services.applicationapi.user.repository.UserRepository;

class EventSignalCaptureHooksTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final String LOCALITY_KEY = "RO/cluj/cluj-napoca";
    private static final String EVENT_KEY = "event-123";
    private static final Instant NOW = Instant.parse("2026-12-28T10:00:00Z");

    private EventInterestRepository interestRepository;
    private UserRepository userRepository;
    private EventsService eventsService;
    private EventDetailsEnrichmentService enrichmentService;
    private EventInterestCalendarSync calendarSync;
    private EventInteractionRecorder interactionRecorder;
    private RecommendationEngine recommendationEngine;
    private EventsProperties properties;
    private Clock clock;
    private EventInterestService interestService;

    @BeforeEach
    void setUp() {
        interestRepository = mock(EventInterestRepository.class);
        userRepository = mock(UserRepository.class);
        eventsService = mock(EventsService.class);
        enrichmentService = mock(EventDetailsEnrichmentService.class);
        calendarSync = mock(EventInterestCalendarSync.class);
        interactionRecorder = mock(EventInteractionRecorder.class);
        recommendationEngine = mock(RecommendationEngine.class);
        properties = new EventsProperties(
                "recorded",
                null,
                URI.create("https://serpapi.com"),
                Duration.ofSeconds(10),
                Duration.ofHours(24),
                ZoneId.of("Europe/Bucharest"),
                URI.create("https://nominatim.openstreetmap.org"),
                Duration.ofSeconds(5),
                "WalkAround-test"
        );
        clock = Clock.fixed(NOW, ZoneId.of("UTC"));
        interestService = new EventInterestService(
                interestRepository,
                userRepository,
                eventsService,
                enrichmentService,
                properties,
                calendarSync,
                interactionRecorder,
                recommendationEngine,
                clock
        );
    }

    @Test
    void markNewSaveRecordsSavedAndEvictsCache() {
        CachedEvent cached = sampleCachedEvent();
        User user = mock(User.class);
        when(interestRepository.findByUser_IdAndEventKey(USER_ID, EVENT_KEY)).thenReturn(Optional.empty());
        when(eventsService.findEvent(LOCALITY_KEY, EVENT_KEY)).thenReturn(Optional.of(cached));
        when(enrichmentService.enrich(LOCALITY_KEY, cached)).thenReturn(EnrichmentResult.basic());
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
        when(interestRepository.save(any(EventInterest.class))).thenAnswer(inv -> inv.getArgument(0));

        interestService.mark(USER_ID, LOCALITY_KEY, EVENT_KEY);

        verify(interactionRecorder).recordSaved(
                USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Concert", "Live music", "Form Space");
        verify(recommendationEngine).evictUser(USER_ID, EventInterestService.EVENT_RECOMMENDATIONS_TASK_NAME);
    }

    @Test
    void markExistingSaveDoesNotDuplicateSavedOrEvictCache() {
        User user = mock(User.class);
        EventInterest existing = new EventInterest(
                user,
                EVENT_KEY,
                LOCALITY_KEY,
                new EventSnapshot("Jazz Concert", NOW.plusSeconds(3600), false, null, "Form Space", null, "Live music", null, null, null),
                NOW
        );
        when(interestRepository.findByUser_IdAndEventKey(USER_ID, EVENT_KEY)).thenReturn(Optional.of(existing));
        when(interestRepository.save(existing)).thenReturn(existing);

        interestService.mark(USER_ID, LOCALITY_KEY, EVENT_KEY);

        verify(interactionRecorder, never()).recordSaved(any(), any(), any(), any(), any(), any());
        verify(recommendationEngine, never()).evictUser(any(), anyString());
    }

    @Test
    void unmarkExistingSaveRecordsUnsavedAndEvictsCache() {
        User user = mock(User.class);
        EventInterest existing = new EventInterest(
                user,
                EVENT_KEY,
                LOCALITY_KEY,
                new EventSnapshot("Jazz Concert", NOW.plusSeconds(3600), false, null, "Form Space", null, "Live music", null, null, null),
                NOW
        );
        when(interestRepository.findByUser_IdAndEventKey(USER_ID, EVENT_KEY)).thenReturn(Optional.of(existing));

        interestService.unmark(USER_ID, EVENT_KEY);

        verify(interactionRecorder).recordUnsaved(
                USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Concert", "Live music", "Form Space");
        verify(recommendationEngine).evictUser(USER_ID, EventInterestService.EVENT_RECOMMENDATIONS_TASK_NAME);
    }

    @Test
    void unmarkMissingSaveDoesNotRecordOrEvict() {
        when(interestRepository.findByUser_IdAndEventKey(USER_ID, EVENT_KEY)).thenReturn(Optional.empty());

        interestService.unmark(USER_ID, EVENT_KEY);

        verify(interactionRecorder, never()).recordUnsaved(any(), any(), any(), any(), any(), any());
        verify(recommendationEngine, never()).evictUser(any(), anyString());
    }

    @Test
    void getDetailsRecordsViewedAndSwallowsTrackingFailure() {
        CachedEvent cached = sampleCachedEvent();
        EventCoordinatesResolver coordinatesResolver = mock(EventCoordinatesResolver.class);
        CalendarActivityLookup calendarLookup = mock(CalendarActivityLookup.class);
        EventInterestService interestServiceMock = mock(EventInterestService.class);
        EventDetailsServiceImpl detailsService = new EventDetailsServiceImpl(
                eventsService,
                interestServiceMock,
                enrichmentService,
                coordinatesResolver,
                calendarLookup,
                interactionRecorder,
                properties,
                clock
        );

        when(eventsService.findEvent(LOCALITY_KEY, EVENT_KEY)).thenReturn(Optional.of(cached));
        when(interestServiceMock.find(USER_ID, EVENT_KEY)).thenReturn(Optional.empty());
        when(enrichmentService.enrich(LOCALITY_KEY, cached)).thenReturn(EnrichmentResult.basic());
        doThrow(new RuntimeException("tracking failed"))
                .when(interactionRecorder).recordViewed(any(), any(), any(), any(), any(), any());

        EventDetails details = detailsService.getDetails(USER_ID, LOCALITY_KEY, EVENT_KEY);

        assertThat(details.title()).isEqualTo("Jazz Concert");
        verify(interactionRecorder).recordViewed(
                USER_ID, EVENT_KEY, LOCALITY_KEY, "Jazz Concert", "Live music", "Form Space");
    }

    private static CachedEvent sampleCachedEvent() {
        return new CachedEvent(
                EVENT_KEY,
                "Jazz Concert",
                NOW.plusSeconds(7200),
                false,
                "Dec 28, 12:00 PM",
                "Form Space",
                "Str. Clinicilor",
                null,
                List.of(),
                null,
                "Live music",
                null,
                null,
                null,
                46.77,
                23.59
        );
    }
}
