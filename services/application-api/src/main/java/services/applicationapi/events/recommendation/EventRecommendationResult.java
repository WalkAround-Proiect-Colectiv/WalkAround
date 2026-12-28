package services.applicationapi.events.recommendation;

import java.util.List;

/**
 * Structured output returned by the LLM and deterministic fallback for event recommendations.
 */
public record EventRecommendationResult(List<RecommendedItem> items) {

    public record RecommendedItem(String eventKey, String reason) {
    }
}
