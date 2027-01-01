package services.applicationapi.ai.core;

import java.util.Objects;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import services.applicationapi.preferences.events.UserPreferencesUpdatedEvent;

/**
 * Evicts cached AI recommendations for a user after their preferences update commits.
 */
@Component
public class AiCacheInvalidationListener {

    private final RecommendationEngine recommendationEngine;

    public AiCacheInvalidationListener(RecommendationEngine recommendationEngine) {
        this.recommendationEngine = Objects.requireNonNull(
                recommendationEngine, "recommendationEngine must not be null");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onUserPreferencesUpdated(UserPreferencesUpdatedEvent event) {
        if (event != null && event.userId() != null) {
            recommendationEngine.evictUser(event.userId());
        }
    }
}
