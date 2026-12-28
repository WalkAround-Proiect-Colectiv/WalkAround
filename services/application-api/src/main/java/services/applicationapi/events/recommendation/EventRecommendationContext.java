package services.applicationapi.events.recommendation;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import services.applicationapi.events.recommendation.EventRuleScorer.ScoredCandidate;

/**
 * Context passed into {@link EventRecommendationTask} for prompt rendering, validation, and rule fallback.
 */
public record EventRecommendationContext(
        String localityKey,
        String localityName,
        LocalDate fromDate,
        LocalDate untilDate,
        int limit,
        List<ScoredCandidate> candidates
) {

    public EventRecommendationContext {
        candidates = candidates == null ? List.of() : List.copyOf(candidates);
    }

    public Map<String, ScoredCandidate> candidatesByKey() {
        Map<String, ScoredCandidate> map = new LinkedHashMap<>();
        for (ScoredCandidate candidate : candidates) {
            map.putIfAbsent(candidate.event().key(), candidate);
        }
        return map;
    }
}
