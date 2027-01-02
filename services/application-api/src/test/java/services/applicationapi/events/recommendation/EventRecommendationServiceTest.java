package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import services.applicationapi.ai.config.AiProperties;
import services.applicationapi.ai.core.RecommendationEngine;
import services.applicationapi.ai.core.RecommendationOutcome;
import services.applicationapi.ai.core.Strategy;
import services.applicationapi.ai.tools.UserContextTools;
import services.applicationapi.events.configurations.EventsProperties;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.EventSnapshot;
import services.applicationapi.events.model.Locality;
import services.applicationapi.events.recommendation.EventRecommendationResult.RecommendedItem;
import services.applicationapi.events.recommendation.EventRecommendationService.EventRecommendations;
import services.applicationapi.events.repository.EventInterestRepository;
import services.applicationapi.events.service.EventsService;
import services.applicationapi.events.service.EventsService.NearbyEvents;
import services.applicationapi.preferences.dto.PreferencesResponse;
import services.applicationapi.preferences.service.PreferencesService;
import services.applicationapi.user.model.User;

class EventRecommendationServiceTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final Locality CLUJ = new Locality("RO/cluj/cluj-napoca", "Cluj-Napoca", "Cluj", "RO");
    private static final Instant NOW = Instant.parse("2026-12-28T10:00:00Z");

    private EventsService eventsService;
    private PreferencesService preferencesService;
    private EventInterestRepository interestRepository;
    private EventInteractionRepository interactionRepository;
    private RecommendationEngine recommendationEngine;
    private EventRecommendationServiceImpl service;

    @BeforeEach
    void setUp() {
        eventsService = mock(EventsService.class);
        preferencesService = mock(PreferencesService.class);
        interestRepository = mock(EventInterestRepository.class);
        interactionRepository = mock(EventInteractionRepository.class);
        recommendationEngine = mock(RecommendationEngine.class);

        EventCategoryClassifier classifier = new EventCategoryClassifier();
        EventRuleScorer ruleScorer = new EventRuleScorer(classifier);
        UserContextTools userContextTools = new UserContextTools(preferencesService);
        EventsProperties eventsProperties = new EventsProperties(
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
        AiProperties aiProperties = new AiProperties(
                true,
                URI.create("http://localhost:11434"),
                "qwen2.5:3b",
                0.0,
                Duration.ofSeconds(20),
                2,
                4,
                Duration.ofHours(1),
                1000,
                20
        );

        service = new EventRecommendationServiceImpl(
                eventsService,
                preferencesService,
                interestRepository,
                interactionRepository,
                classifier,
                ruleScorer,
                recommendationEngine,
                userContextTools,
                eventsProperties,
                aiProperties,
                Clock.fixed(NOW, ZoneId.of("UTC"))
        );
    }

    @Test
    void recommendsEventsViaAiAndMarksDestinationSavesInterested() {
        CachedEvent e1 = event("e1", "Jazz Night", NOW.plusSeconds(86400));
        CachedEvent e2 = event("e2", "Rock Concert", NOW.plusSeconds(86400 * 2));
        when(eventsService.nearby(46.77, 23.59))
                .thenReturn(new NearbyEvents(Optional.of(CLUJ), List.of(e1, e2), NOW, false));
        when(preferencesService.get(USER_ID))
                .thenReturn(new PreferencesResponse(List.of(), List.of(), List.of("cultural_events.concerts")));
        User user = mock(User.class);
        EventInterest destSave = new EventInterest(
                user, "e2", CLUJ.key(),
                new EventSnapshot("Rock Concert", NOW.plusSeconds(86400 * 2), false, null, "Club", null, null, null, null, null),
                NOW
        );
        when(interestRepository.findByUser_IdOrderByCreatedAtDesc(USER_ID)).thenReturn(List.of(destSave));
        when(interactionRepository.findByUserIdAndOccurredAtGreaterThanEqualOrderByOccurredAtDesc(eq(USER_ID), any(), any()))
                .thenReturn(List.of());

        when(recommendationEngine.run(any(), any(), eq(USER_ID), eq("RO/cluj/cluj-napoca|2026-12-28|2027-01-02|5")))
                .thenReturn(RecommendationOutcome.ai(new EventRecommendationResult(List.of(
                        new RecommendedItem("e2", "You saved this rock night"),
                        new RecommendedItem("e1", "Matches your interest in concerts")
                ))));

        EventRecommendations result = service.recommend(
                USER_ID, 46.77, 23.59, LocalDate.of(2026, 12, 28), LocalDate.of(2027, 1, 2), 5
        );

        assertThat(result.strategy()).isEqualTo(Strategy.AI);
        assertThat(result.locality()).contains(CLUJ);
        assertThat(result.stale()).isFalse();
        assertThat(result.items()).hasSize(2);
        assertThat(result.items().get(0).event().key()).isEqualTo("e2");
        assertThat(result.items().get(0).interested()).isTrue();
        assertThat(result.items().get(0).reason()).isEqualTo("You saved this rock night");
        assertThat(result.items().get(1).event().key()).isEqualTo("e1");
        assertThat(result.items().get(1).interested()).isFalse();
    }

    @Test
    void returnsRulesOutcomeWhenEngineFallsBack() {
        CachedEvent e1 = event("e1", "Jazz Night", NOW.plusSeconds(86400));
        when(eventsService.nearby(46.77, 23.59))
                .thenReturn(new NearbyEvents(Optional.of(CLUJ), List.of(e1), NOW, true));
        when(preferencesService.get(USER_ID)).thenReturn(new PreferencesResponse(List.of(), List.of(), List.of()));
        when(interestRepository.findByUser_IdOrderByCreatedAtDesc(USER_ID)).thenReturn(List.of());
        when(interactionRepository.findByUserIdAndOccurredAtGreaterThanEqualOrderByOccurredAtDesc(eq(USER_ID), any(), any()))
                .thenReturn(List.of());

        when(recommendationEngine.run(any(), any(), eq(USER_ID), eq("RO/cluj/cluj-napoca|null|null|10")))
                .thenReturn(RecommendationOutcome.rules(
                        new EventRecommendationResult(List.of(new RecommendedItem("e1", "Upcoming in Cluj-Napoca"))),
                        "ai_disabled"
                ));

        EventRecommendations result = service.recommend(USER_ID, 46.77, 23.59, null, null, 10);

        assertThat(result.strategy()).isEqualTo(Strategy.RULES);
        assertThat(result.stale()).isTrue();
        assertThat(result.items()).hasSize(1);
        assertThat(result.items().get(0).reason()).isEqualTo("Upcoming in Cluj-Napoca");
        verify(recommendationEngine).run(any(), any(), eq(USER_ID), eq("RO/cluj/cluj-napoca|null|null|10"));
    }

    @Test
    void returnsEmptyWithoutCallingEngineWhenNoLocalityOrNoMatchingDates() {
        when(eventsService.nearby(0.0, 0.0))
                .thenReturn(new NearbyEvents(Optional.empty(), List.of(), null, false));

        EventRecommendations noLocality = service.recommend(USER_ID, 0.0, 0.0, null, null, 10);
        assertThat(noLocality.locality()).isEmpty();
        assertThat(noLocality.items()).isEmpty();
        assertThat(noLocality.strategy()).isEqualTo(Strategy.RULES);

        CachedEvent e1 = event("e1", "Jazz Night", Instant.parse("2027-01-10T18:00:00Z"));
        when(eventsService.nearby(46.77, 23.59))
                .thenReturn(new NearbyEvents(Optional.of(CLUJ), List.of(e1), NOW, false));
        when(preferencesService.get(USER_ID)).thenReturn(new PreferencesResponse(List.of(), List.of(), List.of()));
        when(interestRepository.findByUser_IdOrderByCreatedAtDesc(USER_ID)).thenReturn(List.of());
        when(interactionRepository.findByUserIdAndOccurredAtGreaterThanEqualOrderByOccurredAtDesc(eq(USER_ID), any(), any()))
                .thenReturn(List.of());

        EventRecommendations noDates = service.recommend(
                USER_ID, 46.77, 23.59, LocalDate.of(2026, 12, 29), LocalDate.of(2026, 12, 30), 10
        );
        assertThat(noDates.items()).isEmpty();
        verifyNoInteractions(recommendationEngine);
    }

    private static CachedEvent event(String key, String title, Instant startsAt) {
        return new CachedEvent(
                key, title, startsAt, false, null, "Club", null, null,
                List.of(), null, null, null, null, null, null, null
        );
    }
}
