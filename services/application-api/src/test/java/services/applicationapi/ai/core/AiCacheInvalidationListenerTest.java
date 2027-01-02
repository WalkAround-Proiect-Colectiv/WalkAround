package services.applicationapi.ai.core;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import services.applicationapi.preferences.events.UserPreferencesUpdatedEvent;

class AiCacheInvalidationListenerTest {

    @Test
    void evictsUserRecommendationsWhenPreferencesUpdated() {
        RecommendationEngine recommendationEngine = mock(RecommendationEngine.class);
        AiCacheInvalidationListener listener = new AiCacheInvalidationListener(recommendationEngine);
        UUID userId = UUID.randomUUID();

        listener.onUserPreferencesUpdated(new UserPreferencesUpdatedEvent(userId));

        verify(recommendationEngine).evictUser(userId);
    }

    @Test
    void ignoresNullEventOrMissingUserId() {
        RecommendationEngine recommendationEngine = mock(RecommendationEngine.class);
        AiCacheInvalidationListener listener = new AiCacheInvalidationListener(recommendationEngine);

        listener.onUserPreferencesUpdated(null);
        listener.onUserPreferencesUpdated(new UserPreferencesUpdatedEvent(null));

        verifyNoInteractions(recommendationEngine);
    }
}
