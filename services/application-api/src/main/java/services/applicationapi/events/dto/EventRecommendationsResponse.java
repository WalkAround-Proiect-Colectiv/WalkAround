package services.applicationapi.events.dto;

import java.time.Instant;
import java.util.List;
import services.applicationapi.ai.core.Strategy;

/**
 * Personalized upcoming event recommendations for a destination locality.
 */
public record EventRecommendationsResponse(
        LocalityResponse locality,
        List<RecommendedEventResponse> items,
        Strategy strategy,
        Instant fetchedAt,
        boolean stale,
        String attribution
) {
}
