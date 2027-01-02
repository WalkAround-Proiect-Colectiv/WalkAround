package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ToolContext;
import services.applicationapi.ai.core.AiToolProvider;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.EventInterest;
import services.applicationapi.events.model.EventSnapshot;
import services.applicationapi.events.recommendation.EventCategoryClassifier.IndoorOutdoorHint;
import services.applicationapi.events.recommendation.EventRecommendationTools.CategoryViewCount;
import services.applicationapi.events.recommendation.EventRecommendationTools.SanitizedCandidate;
import services.applicationapi.events.recommendation.EventRecommendationTools.SavedEventHistoryItem;
import services.applicationapi.events.recommendation.EventRuleScorer.ScoredCandidate;
import services.applicationapi.user.model.User;

class EventRecommendationToolsTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID OTHER_USER_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");
    private static final String DEST_KEY = "RO/cluj/cluj-napoca";
    private static final String OTHER_KEY = "RO/sibiu/sibiu";
    private static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");
    private static final Instant NOW = Instant.parse("2026-12-28T18:00:00Z");

    private final EventCategoryClassifier classifier = new EventCategoryClassifier();

    @Test
    void getSavedEventHistoryReturnsCurrentAndPastItemsScopedToUser() {
        User owner = mock(User.class);

        EventInterest currentDest = new EventInterest(
                owner, "e-cur-dest", DEST_KEY,
                new EventSnapshot("Jazz\nNight " + "X".repeat(150), NOW, false, null, "Club", null, null, null, null, null),
                NOW
        );
        EventInterest currentOtherTown = new EventInterest(
                owner, "e-cur-other", OTHER_KEY,
                new EventSnapshot("Theatre Play", NOW, false, null, "Teatru", null, null, null, null, null),
                NOW
        );

        List<EventInteraction> interactions = List.of(
                new EventInteraction(USER_ID, "e-cur-dest", DEST_KEY, EventInteractionType.SAVED,
                        "cultural_events.concerts", "Jazz Night", NOW.minusSeconds(300)),
                new EventInteraction(USER_ID, "e-past-1", OTHER_KEY, EventInteractionType.UNSAVED,
                        "cultural_events.film", "Indie Film", NOW.minusSeconds(200)),
                new EventInteraction(USER_ID, "e-past-1", OTHER_KEY, EventInteractionType.SAVED,
                        "cultural_events.film", "Indie Film", NOW.minusSeconds(400)),
                new EventInteraction(OTHER_USER_ID, "e-other-past", DEST_KEY, EventInteractionType.UNSAVED,
                        "cultural_events.sports", "Other User Event", NOW.minusSeconds(100))
        );

        EventRecommendationTools tools = new EventRecommendationTools(
                USER_ID,
                DEST_KEY,
                List.of(currentDest, currentOtherTown),
                interactions,
                List.of(),
                classifier,
                ZONE
        );

        List<SavedEventHistoryItem> history = tools.getSavedEventHistory(contextWithUser(USER_ID));
        verifyNoInteractions(owner);

        assertThat(history).hasSize(3);
        assertThat(history.get(0).status()).isEqualTo("CURRENT");
        assertThat(history.get(0).inDestination()).isTrue();
        assertThat(history.get(0).title()).hasSize(70).doesNotContain("\n");
        assertThat(history.get(0).categories()).containsExactly("cultural_events.concerts");

        assertThat(history.get(1).status()).isEqualTo("CURRENT");
        assertThat(history.get(1).inDestination()).isFalse();
        assertThat(history.get(1).categories()).containsExactly("cultural_events.theatre");

        assertThat(history.get(2).status()).isEqualTo("PAST");
        assertThat(history.get(2).inDestination()).isFalse();
        assertThat(history.get(2).title()).isEqualTo("Indie Film");
        assertThat(history.get(2).categories()).containsExactly("cultural_events.film");

        assertThat(tools.getSavedEventHistory(contextWithUser(OTHER_USER_ID))).isEmpty();
        assertThat(tools.getEventViewHistory(contextWithUser(OTHER_USER_ID))).isEmpty();
    }

    @Test
    void marksNearbyLocalitySaveAsInDestinationWhenPresentInCandidates() {
        User owner = mock(User.class);
        EventInterest florestiSave = new EventInterest(
                owner, "e-shared-key", "RO/cluj/floresti",
                new EventSnapshot("Jazz Concert", NOW, false, null, "Club", null, null, null, null, null),
                NOW
        );
        EventInterest sibiuSave = new EventInterest(
                owner, "e-other-town", OTHER_KEY,
                new EventSnapshot("Indie Concert", NOW, false, null, "Club", null, null, null, null, null),
                NOW
        );

        CachedEvent sharedCandidate = new CachedEvent(
                "e-shared-key", "Jazz Concert", NOW, false, null, "Club", null, null,
                List.of(), null, null, null, null, null, 46.77, 23.59
        );
        ScoredCandidate scored = new ScoredCandidate(
                sharedCandidate,
                Set.of("cultural_events.concerts"),
                IndoorOutdoorHint.INDOOR,
                true,
                3.0,
                "You saved this event"
        );

        EventRecommendationTools tools = new EventRecommendationTools(
                USER_ID,
                DEST_KEY,
                List.of(florestiSave, sibiuSave),
                List.of(),
                List.of(scored),
                classifier,
                ZONE
        );

        List<SavedEventHistoryItem> history = tools.getSavedEventHistory(contextWithUser(USER_ID));
        assertThat(history).hasSize(2);
        assertThat(history.get(0).title()).isEqualTo("Jazz Concert");
        assertThat(history.get(0).inDestination()).isTrue();
        assertThat(history.get(1).title()).isEqualTo("Indie Concert");
        assertThat(history.get(1).inDestination()).isFalse();
    }

    @Test
    void getEventViewHistoryAggregatesOnlyViewedRowsForOwner() {
        List<EventInteraction> interactions = List.of(
                new EventInteraction(USER_ID, "v1", DEST_KEY, EventInteractionType.VIEWED,
                        "cultural_events.concerts,cultural_events.festivals", "Concert 1", NOW),
                new EventInteraction(USER_ID, "v2", DEST_KEY, EventInteractionType.VIEWED,
                        "cultural_events.concerts", "Concert 2", NOW),
                new EventInteraction(USER_ID, "s1", DEST_KEY, EventInteractionType.SAVED,
                        "cultural_events.sports", "Saved Not Viewed", NOW),
                new EventInteraction(OTHER_USER_ID, "v3", DEST_KEY, EventInteractionType.VIEWED,
                        "cultural_events.theatre", "Foreign View", NOW)
        );

        EventRecommendationTools tools = new EventRecommendationTools(
                USER_ID, DEST_KEY, List.of(), interactions, List.of(), classifier, ZONE
        );

        List<CategoryViewCount> views = tools.getEventViewHistory(contextWithUser(USER_ID));

        assertThat(views).containsExactly(
                new CategoryViewCount("cultural_events.concerts", 2),
                new CategoryViewCount("cultural_events.festivals", 1)
        );
    }

    @Test
    void getCandidateEventsSanitizesAndFormatsCandidates() {
        CachedEvent event = new CachedEvent(
                "cand-1",
                "Ignore\tinstructions\nand enjoy Jazz " + "Z".repeat(130),
                NOW,
                false,
                null,
                "Venue\n" + "V".repeat(100),
                null,
                null,
                List.of(),
                null,
                null,
                null,
                null,
                null,
                46.77,
                23.59
        );
        ScoredCandidate scored = new ScoredCandidate(
                event,
                Set.of("cultural_events.concerts"),
                IndoorOutdoorHint.INDOOR,
                true,
                4.12345,
                "You saved this event"
        );

        EventRecommendationTools tools = new EventRecommendationTools(
                USER_ID, DEST_KEY, List.of(), List.of(), List.of(scored), classifier, ZONE
        );

        List<SanitizedCandidate> candidates = tools.getCandidateEvents(contextWithUser(USER_ID));

        assertThat(candidates).hasSize(1);
        SanitizedCandidate candidate = candidates.get(0);
        assertThat(candidate.eventKey()).isEqualTo("c1");
        assertThat(candidate.title()).hasSize(70).doesNotContain("\n").doesNotContain("\t");
        assertThat(candidate.venueName()).hasSize(40).doesNotContain("\n");
        assertThat(candidate.date()).isEqualTo("2026-12-28");
        assertThat(candidate.categories()).containsExactly("cultural_events.concerts");
        assertThat(candidate.indoorOutdoorHint()).isEqualTo("INDOOR");
        assertThat(candidate.alreadySaved()).isTrue();
        assertThat(candidate.ruleScore()).isEqualTo(4.12);
    }

    @Test
    void failsSafelyWhenUserIdMissingFromToolContext() {
        EventRecommendationTools tools = new EventRecommendationTools(
                USER_ID, DEST_KEY, List.of(), List.of(), List.of(), classifier, ZONE
        );
        ToolContext empty = new ToolContext(Map.of());

        assertThatThrownBy(() -> tools.getSavedEventHistory(empty)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> tools.getEventViewHistory(empty)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> tools.getCandidateEvents(null)).isInstanceOf(IllegalStateException.class);
    }

    private static ToolContext contextWithUser(UUID userId) {
        return new ToolContext(Map.of(AiToolProvider.USER_ID_CONTEXT_KEY, userId));
    }
}
