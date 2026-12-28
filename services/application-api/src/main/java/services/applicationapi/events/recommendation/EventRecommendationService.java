package services.applicationapi.events.recommendation;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import services.applicationapi.ai.core.Strategy;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.Locality;

/**
 * Orchestrates upcoming event lookup, user signal gathering, deterministic pre-scoring,
 * and {@code RecommendationEngine} execution for destination event recommendations.
 */
public interface EventRecommendationService {

    record RecommendedEventItem(
            CachedEvent event,
            String localityKey,
            boolean interested,
            String reason
    ) {
    }

    record EventRecommendations(
            Optional<Locality> locality,
            List<RecommendedEventItem> items,
            Strategy strategy,
            Instant fetchedAt,
            boolean stale
    ) {
    }

    EventRecommendations recommend(
            UUID userId,
            double latitude,
            double longitude,
            LocalDate fromDate,
            LocalDate untilDate,
            int limit
    );
}
