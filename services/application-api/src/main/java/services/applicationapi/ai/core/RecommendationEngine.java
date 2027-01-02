package services.applicationapi.ai.core;

import java.util.UUID;

/**
 * Reusable local-LLM recommendation engine with caching, concurrency limits, timeouts,
 * structured output validation, and deterministic rule fallback.
 */
public interface RecommendationEngine {

    <C, R> RecommendationOutcome<R> run(
            RecommendationTask<C, R> task,
            C context,
            UUID userId,
            String cacheKey
    );

    void evictUser(UUID userId);

    void evictUser(UUID userId, String taskName);
}
