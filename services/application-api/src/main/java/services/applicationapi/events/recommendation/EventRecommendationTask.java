package services.applicationapi.events.recommendation;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import services.applicationapi.ai.core.AiToolProvider;
import services.applicationapi.ai.core.RecommendationTask;
import services.applicationapi.ai.exceptions.AiValidationException;
import services.applicationapi.events.recommendation.EventRecommendationResult.RecommendedItem;
import services.applicationapi.events.recommendation.EventRuleScorer.ScoredCandidate;
import services.applicationapi.events.service.EventInterestService;

/**
 * {@link RecommendationTask} that ranks and explains upcoming destination events using local AI tools,
 * validating every output key against pre-scored candidates and filling gaps from deterministic rules.
 */
public class EventRecommendationTask
        implements RecommendationTask<EventRecommendationContext, EventRecommendationResult> {

    public static final String TASK_NAME = EventInterestService.EVENT_RECOMMENDATIONS_TASK_NAME;
    private static final String SYSTEM_PROMPT_RESOURCE = "ai/prompts/event-recommendation-v1.st";
    private static final int MAX_REASON_LENGTH = 120;
    private static final Pattern INTERNAL_TOKEN_PATTERN = Pattern.compile(
            "\\b(?:cultural_events|indoor_outdoor|event_distance|trip_budget|hobbies|food_cuisine)\\.[a-z0-9_]+\\b"
                    + "|\\b(?:alreadySaved|inDestination|ruleScore|eventKey|localityKey"
                    + "|getUserPreferences|getSavedEventHistory|getEventViewHistory|getCandidateEvents)\\b"
    );
    private static final Pattern THIRD_PERSON_USER_PATTERN = Pattern.compile(
            "(?i)\\b(?:the\\s+user|user\\s+(?:has|prefers|likes|loves|saved|viewed|is|expressed|showed)|user's)\\b"
    );
    private static final String SYSTEM_PROMPT = loadSystemPrompt();

    private final List<AiToolProvider> tools;

    public EventRecommendationTask(List<AiToolProvider> tools) {
        this.tools = tools == null ? List.of() : List.copyOf(tools);
    }

    @Override
    public String name() {
        return TASK_NAME;
    }

    @Override
    public String systemPrompt() {
        return SYSTEM_PROMPT;
    }

    @Override
    public String userPrompt(EventRecommendationContext context) {
        Objects.requireNonNull(context, "context must not be null");
        StringBuilder sb = new StringBuilder();
        sb.append("Recommend up to ").append(Math.max(1, context.limit()))
                .append(" upcoming events for destination \"")
                .append(context.localityName() != null ? context.localityName() : context.localityKey())
                .append("\"");
        if (context.fromDate() != null && context.untilDate() != null) {
            sb.append(" between ").append(context.fromDate()).append(" and ").append(context.untilDate());
        } else if (context.fromDate() != null) {
            sb.append(" from ").append(context.fromDate()).append(" onwards");
        } else if (context.untilDate() != null) {
            sb.append(" until ").append(context.untilDate());
        }
        sb.append(". Call the tools first, then output JSON with `items` containing `eventKey` and `reason`.");
        return sb.toString();
    }

    @Override
    public List<AiToolProvider> tools() {
        return tools;
    }

    @Override
    public Class<EventRecommendationResult> resultType() {
        return EventRecommendationResult.class;
    }

    @Override
    public EventRecommendationResult validate(EventRecommendationResult rawResult, EventRecommendationContext context) {
        Objects.requireNonNull(context, "context must not be null");
        int targetCount = Math.min(Math.max(0, context.limit()), context.candidates().size());
        if (targetCount == 0) {
            return new EventRecommendationResult(List.of());
        }

        Map<String, ScoredCandidate> candidatesByKeyOrAlias = context.candidatesByKeyOrAlias();
        List<RecommendedItem> validated = new ArrayList<>(targetCount);
        Set<String> seenKeys = new LinkedHashSet<>();

        if (rawResult != null && rawResult.items() != null) {
            for (RecommendedItem item : rawResult.items()) {
                if (validated.size() >= targetCount) {
                    break;
                }
                if (item == null || item.eventKey() == null) {
                    continue;
                }
                ScoredCandidate candidate = candidatesByKeyOrAlias.get(item.eventKey().trim());
                if (candidate == null) {
                    continue;
                }
                String canonicalKey = candidate.event().key();
                if (!seenKeys.add(canonicalKey)) {
                    continue;
                }
                String reason = sanitizeReason(item.reason(), candidate.ruleReason());
                validated.add(new RecommendedItem(canonicalKey, reason));
            }
        }

        if (validated.isEmpty()) {
            throw new AiValidationException("Model returned no valid candidate event keys");
        }

        if (validated.size() < targetCount) {
            for (ScoredCandidate candidate : context.candidates()) {
                if (validated.size() >= targetCount) {
                    break;
                }
                String key = candidate.event().key();
                if (seenKeys.add(key)) {
                    validated.add(new RecommendedItem(key, sanitizeReason(candidate.ruleReason(), "Upcoming event")));
                }
            }
        }

        return new EventRecommendationResult(List.copyOf(validated));
    }

    @Override
    public EventRecommendationResult fallback(EventRecommendationContext context) {
        Objects.requireNonNull(context, "context must not be null");
        int targetCount = Math.min(Math.max(0, context.limit()), context.candidates().size());
        List<RecommendedItem> items = context.candidates().stream()
                .limit(targetCount)
                .map(candidate -> new RecommendedItem(
                        candidate.event().key(),
                        sanitizeReason(candidate.ruleReason(), "Upcoming event")
                ))
                .toList();
        return new EventRecommendationResult(items);
    }

    private static String sanitizeReason(String rawReason, String fallbackReason) {
        String candidate = rawReason;
        if (candidate == null || candidate.isBlank() || isNotUserFriendly(candidate)) {
            candidate = fallbackReason;
        }
        if (candidate == null || candidate.isBlank()) {
            return "Upcoming event";
        }
        String collapsed = candidate.replaceAll("[\\p{Cntrl}\\s]+", " ").trim();
        if (collapsed.isEmpty()) {
            return "Upcoming event";
        }
        return collapsed.length() <= MAX_REASON_LENGTH ? collapsed : collapsed.substring(0, MAX_REASON_LENGTH);
    }

    private static boolean isNotUserFriendly(String reason) {
        return INTERNAL_TOKEN_PATTERN.matcher(reason).find()
                || THIRD_PERSON_USER_PATTERN.matcher(reason).find();
    }

    private static String loadSystemPrompt() {
        ClassPathResource resource = new ClassPathResource(SYSTEM_PROMPT_RESOURCE);
        try (var in = resource.getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new UncheckedIOException("Failed to load prompt template " + SYSTEM_PROMPT_RESOURCE, ex);
        }
    }
}
