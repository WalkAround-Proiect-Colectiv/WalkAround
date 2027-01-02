package services.applicationapi.events.recommendation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import services.applicationapi.ai.exceptions.AiValidationException;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.recommendation.EventCategoryClassifier.IndoorOutdoorHint;
import services.applicationapi.events.recommendation.EventRecommendationResult.RecommendedItem;
import services.applicationapi.events.recommendation.EventRuleScorer.ScoredCandidate;
import tools.jackson.databind.ObjectMapper;

class EventRecommendationTaskTest {

    private static final Instant NOW = Instant.parse("2026-12-28T18:00:00Z");

    private final EventRecommendationTask task = new EventRecommendationTask(List.of());

    @Test
    void loadsSystemPromptFromClasspathAndFormatsUserPrompt() {
        assertThat(task.name()).isEqualTo("event-recommendations");
        assertThat(task.systemPrompt())
                .contains("getCandidateEvents")
                .contains("eventKey")
                .contains("second person")
                .contains("Never use third person");

        EventRecommendationContext context = new EventRecommendationContext(
                "RO/cluj/cluj-napoca",
                "Cluj-Napoca",
                LocalDate.of(2026, 12, 29),
                LocalDate.of(2027, 1, 2),
                5,
                List.of()
        );
        assertThat(task.userPrompt(context))
                .contains("Cluj-Napoca")
                .contains("2026-12-29")
                .contains("2027-01-02")
                .contains("5");
    }

    @Test
    void validateDropsHallucinatedAndDuplicateKeysAndFillsRemainingFromRules() {
        ScoredCandidate c1 = candidate("k1", "Rule reason 1");
        ScoredCandidate c2 = candidate("k2", "Rule reason 2");
        ScoredCandidate c3 = candidate("k3", "Rule reason 3");

        EventRecommendationContext context = new EventRecommendationContext(
                "RO/cluj/cluj-napoca", "Cluj-Napoca", null, null, 3, List.of(c1, c2, c3)
        );

        EventRecommendationResult raw = new EventRecommendationResult(List.of(
                new RecommendedItem("invented-key", "Fake"),
                new RecommendedItem("c2", "   "),
                new RecommendedItem("k2", "Duplicate should be dropped"),
                new RecommendedItem("c3", "A".repeat(150))
        ));

        EventRecommendationResult validated = task.validate(raw, context);

        assertThat(validated.items()).hasSize(3);
        assertThat(validated.items().get(0)).isEqualTo(new RecommendedItem("k2", "Rule reason 2"));
        assertThat(validated.items().get(1).eventKey()).isEqualTo("k3");
        assertThat(validated.items().get(1).reason()).hasSize(120);
        assertThat(validated.items().get(2)).isEqualTo(new RecommendedItem("k1", "Rule reason 1"));
    }

    @Test
    void validateReplacesRoboticOrInternalIdReasonsWithRuleFallback() {
        ScoredCandidate c1 = candidate("k1", "Matches your interest in theatre");
        ScoredCandidate c2 = candidate("k2", "Matches your interest in concerts");
        ScoredCandidate c3 = candidate("k3", "Upcoming in Cluj-Napoca");

        EventRecommendationContext context = new EventRecommendationContext(
                "RO/cluj/cluj-napoca", "Cluj-Napoca", null, null, 3, List.of(c1, c2, c3)
        );

        EventRecommendationResult raw = new EventRecommendationResult(List.of(
                new RecommendedItem("c1",
                        "User has explicit preference for cultural_events.theatre events and this event matches their interests."),
                new RecommendedItem("c2", "Matches cultural_events.concerts (ruleScore 5.0)"),
                new RecommendedItem("c3", "A cozy theatre evening tailored to your tastes")
        ));

        EventRecommendationResult validated = task.validate(raw, context);

        assertThat(validated.items()).containsExactly(
                new RecommendedItem("k1", "Matches your interest in theatre"),
                new RecommendedItem("k2", "Matches your interest in concerts"),
                new RecommendedItem("k3", "A cozy theatre evening tailored to your tastes")
        );
    }

    @Test
    void validateThrowsAiValidationExceptionWhenNoAiItemsSurvive() {
        ScoredCandidate c1 = candidate("k1", "Rule reason 1");
        EventRecommendationContext context = new EventRecommendationContext(
                "RO/cluj/cluj-napoca", "Cluj-Napoca", null, null, 2, List.of(c1)
        );

        assertThatThrownBy(() -> task.validate(new EventRecommendationResult(List.of()), context))
                .isInstanceOf(AiValidationException.class);
        assertThatThrownBy(() -> task.validate(
                new EventRecommendationResult(List.of(new RecommendedItem("invented-key", "Fake"))),
                context
        )).isInstanceOf(AiValidationException.class);
        assertThatThrownBy(() -> task.validate(null, context))
                .isInstanceOf(AiValidationException.class);
    }

    @Test
    void fallbackReturnsTopRuleRankedCandidatesWithinLimit() {
        ScoredCandidate c1 = candidate("k1", "Rule reason 1");
        ScoredCandidate c2 = candidate("k2", "Rule reason 2");
        ScoredCandidate c3 = candidate("k3", "Rule reason 3");

        EventRecommendationContext context = new EventRecommendationContext(
                "RO/cluj/cluj-napoca", "Cluj-Napoca", null, null, 2, List.of(c1, c2, c3)
        );

        EventRecommendationResult fallback = task.fallback(context);

        assertThat(fallback.items()).containsExactly(
                new RecommendedItem("k1", "Rule reason 1"),
                new RecommendedItem("k2", "Rule reason 2")
        );
    }

    @Test
    void deserializesBothObjectWrapperAndBareJsonArray() {
        ObjectMapper mapper = new ObjectMapper();

        EventRecommendationResult fromObject = mapper.readValue(
                "{\"items\":[{\"eventKey\":\"c1\",\"reason\":\"Jazz night\"}]}",
                EventRecommendationResult.class
        );
        assertThat(fromObject.items()).containsExactly(new RecommendedItem("c1", "Jazz night"));

        EventRecommendationResult fromArray = mapper.readValue(
                "[{\"eventKey\":\"c2\",\"reason\":\"Food festival\"}]",
                EventRecommendationResult.class
        );
        assertThat(fromArray.items()).containsExactly(new RecommendedItem("c2", "Food festival"));
    }

    private static ScoredCandidate candidate(String key, String ruleReason) {
        CachedEvent event = new CachedEvent(
                key, "Event " + key, NOW, false, null, "Venue", null, null,
                List.of(), null, null, null, null, null, null, null
        );
        return new ScoredCandidate(event, Set.of(), IndoorOutdoorHint.UNKNOWN, false, 1.0, ruleReason);
    }
}
