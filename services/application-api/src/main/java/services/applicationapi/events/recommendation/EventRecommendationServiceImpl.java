package services.applicationapi.events.recommendation;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import services.applicationapi.ai.config.AiProperties;
import services.applicationapi.ai.core.RecommendationEngine;
import services.applicationapi.ai.core.RecommendationOutcome;
import services.applicationapi.ai.core.Strategy;
import services.applicationapi.ai.tools.UserContextTools;
import services.applicationapi.events.configurations.EventsProperties;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.Locality;
import services.applicationapi.events.recommendation.EventRecommendationResult.RecommendedItem;
import services.applicationapi.events.recommendation.EventRuleScorer.ScoredCandidate;
import services.applicationapi.events.recommendation.EventRuleScorer.UserSignals;
import services.applicationapi.events.repository.EventInterestRepository;
import services.applicationapi.events.service.EventsService;
import services.applicationapi.preferences.dto.PreferencesResponse;
import services.applicationapi.preferences.service.PreferencesService;

@Service
public class EventRecommendationServiceImpl implements EventRecommendationService {

    private static final Duration INTERACTION_LOOKBACK = Duration.ofDays(180);
    private static final int INTERACTION_QUERY_LIMIT = 100;

    private final EventsService eventsService;
    private final PreferencesService preferencesService;
    private final EventInterestRepository interestRepository;
    private final EventInteractionRepository interactionRepository;
    private final EventCategoryClassifier classifier;
    private final EventRuleScorer ruleScorer;
    private final RecommendationEngine recommendationEngine;
    private final UserContextTools userContextTools;
    private final EventsProperties eventsProperties;
    private final AiProperties aiProperties;
    private final Clock clock;

    public EventRecommendationServiceImpl(
            EventsService eventsService,
            PreferencesService preferencesService,
            EventInterestRepository interestRepository,
            EventInteractionRepository interactionRepository,
            EventCategoryClassifier classifier,
            EventRuleScorer ruleScorer,
            RecommendationEngine recommendationEngine,
            UserContextTools userContextTools,
            EventsProperties eventsProperties,
            AiProperties aiProperties,
            @Qualifier("eventsClock") Clock clock
    ) {
        this.eventsService = Objects.requireNonNull(eventsService, "eventsService must not be null");
        this.preferencesService = Objects.requireNonNull(preferencesService, "preferencesService must not be null");
        this.interestRepository = Objects.requireNonNull(interestRepository, "interestRepository must not be null");
        this.interactionRepository = Objects.requireNonNull(interactionRepository, "interactionRepository must not be null");
        this.classifier = Objects.requireNonNull(classifier, "classifier must not be null");
        this.ruleScorer = Objects.requireNonNull(ruleScorer, "ruleScorer must not be null");
        this.recommendationEngine = Objects.requireNonNull(recommendationEngine, "recommendationEngine must not be null");
        this.userContextTools = Objects.requireNonNull(userContextTools, "userContextTools must not be null");
        this.eventsProperties = Objects.requireNonNull(eventsProperties, "eventsProperties must not be null");
        this.aiProperties = Objects.requireNonNull(aiProperties, "aiProperties must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    @Override
    @Transactional(readOnly = true)
    public EventRecommendations recommend(
            UUID userId,
            double latitude,
            double longitude,
            LocalDate fromDate,
            LocalDate untilDate,
            int limit
    ) {
        EventsService.NearbyEvents nearby = eventsService.nearby(latitude, longitude);
        if (nearby.locality().isEmpty() || nearby.events().isEmpty()) {
            return new EventRecommendations(
                    nearby.locality(),
                    List.of(),
                    Strategy.RULES,
                    nearby.fetchedAt(),
                    nearby.stale()
            );
        }

        Locality locality = nearby.locality().get();
        Instant now = clock.instant();
        ZoneId zone = eventsProperties.timeZone();

        PreferencesResponse prefs = preferencesService.get(userId);
        Set<String> selectedPrefs = prefs != null && prefs.selectedOptionIds() != null
                ? Set.copyOf(prefs.selectedOptionIds())
                : Set.of();
        List<EventInterest> activeSaves = interestRepository.findByUser_IdOrderByCreatedAtDesc(userId);
        Instant since = now.minus(INTERACTION_LOOKBACK);
        List<EventInteraction> interactions = interactionRepository
                .findByUserIdAndOccurredAtGreaterThanEqualOrderByOccurredAtDesc(
                        userId, since, PageRequest.of(0, INTERACTION_QUERY_LIMIT));

        UserSignals signals = new UserSignals(selectedPrefs, activeSaves, interactions);
        List<ScoredCandidate> scored = ruleScorer.filterAndRank(
                nearby.events(),
                locality.key(),
                locality.name(),
                fromDate,
                untilDate,
                signals,
                now,
                zone,
                aiProperties.maxCandidates()
        );

        if (scored.isEmpty()) {
            return new EventRecommendations(
                    nearby.locality(),
                    List.of(),
                    Strategy.RULES,
                    nearby.fetchedAt(),
                    nearby.stale()
            );
        }

        EventRecommendationContext context = new EventRecommendationContext(
                locality.key(),
                locality.name(),
                fromDate,
                untilDate,
                limit,
                scored
        );
        EventRecommendationTools eventTools = new EventRecommendationTools(
                locality.key(),
                activeSaves,
                interactions,
                scored,
                classifier,
                zone
        );
        EventRecommendationTask task = new EventRecommendationTask(List.of(userContextTools, eventTools));
        String cacheKey = locality.key() + "|" + fromDate + "|" + untilDate + "|" + limit;

        RecommendationOutcome<EventRecommendationResult> outcome =
                recommendationEngine.run(task, context, userId, cacheKey);

        Map<String, ScoredCandidate> candidatesByKey = context.candidatesByKey();
        List<RecommendedEventItem> items = new ArrayList<>();
        if (outcome.result() != null && outcome.result().items() != null) {
            for (RecommendedItem item : outcome.result().items()) {
                ScoredCandidate candidate = candidatesByKey.get(item.eventKey());
                if (candidate == null) {
                    continue;
                }
                items.add(new RecommendedEventItem(
                        candidate.event(),
                        locality.key(),
                        candidate.alreadySaved(),
                        item.reason()
                ));
            }
        }

        return new EventRecommendations(
                nearby.locality(),
                List.copyOf(items),
                outcome.strategy(),
                nearby.fetchedAt(),
                nearby.stale()
        );
    }
}
