package services.applicationapi.ai.core;

import java.util.Objects;

/**
 * Result produced by {@link RecommendationEngine} along with the strategy used.
 *
 * @param result         recommendation payload
 * @param strategy       whether the result came from {@link Strategy#AI} or {@link Strategy#RULES}
 * @param fallbackReason non-null machine-readable reason when {@code strategy == Strategy.RULES}; {@code null} for {@code AI}
 */
public record RecommendationOutcome<R>(R result, Strategy strategy, String fallbackReason) {

    public RecommendationOutcome {
        Objects.requireNonNull(strategy, "strategy must not be null");
    }

    public static <R> RecommendationOutcome<R> ai(R result) {
        return new RecommendationOutcome<>(result, Strategy.AI, null);
    }

    public static <R> RecommendationOutcome<R> rules(R result, String fallbackReason) {
        return new RecommendationOutcome<>(result, Strategy.RULES, fallbackReason);
    }
}
