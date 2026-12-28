package services.applicationapi.events.recommendation;

import java.util.ArrayList;
import java.util.List;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * Structured output returned by the LLM and deterministic fallback for event recommendations.
 */
@JsonDeserialize(using = EventRecommendationResult.Deserializer.class)
public record EventRecommendationResult(List<RecommendedItem> items) {

    public record RecommendedItem(String eventKey, String reason) {
    }

    static final class Deserializer extends ValueDeserializer<EventRecommendationResult> {

        @Override
        public EventRecommendationResult deserialize(JsonParser parser, DeserializationContext context) {
            JsonNode root = parser.readValueAsTree();
            JsonNode arrayNode = resolveArrayNode(root);
            if (arrayNode == null || !arrayNode.isArray()) {
                return new EventRecommendationResult(List.of());
            }
            List<RecommendedItem> parsed = new ArrayList<>(arrayNode.size());
            for (JsonNode element : arrayNode) {
                if (element == null || !element.isObject()) {
                    continue;
                }
                String eventKey = firstText(element, "eventKey", "key", "id");
                String reason = firstText(element, "reason");
                parsed.add(new RecommendedItem(eventKey, reason));
            }
            return new EventRecommendationResult(List.copyOf(parsed));
        }

        private static JsonNode resolveArrayNode(JsonNode root) {
            if (root == null || root.isNull()) {
                return null;
            }
            if (root.isArray()) {
                return root;
            }
            if (root.isObject()) {
                JsonNode items = root.get("items");
                if (items != null && items.isArray()) {
                    return items;
                }
                for (var entry : root.properties()) {
                    if (entry.getValue() != null && entry.getValue().isArray()) {
                        return entry.getValue();
                    }
                }
            }
            return null;
        }

        private static String firstText(JsonNode node, String... fieldNames) {
            for (String field : fieldNames) {
                JsonNode value = node.get(field);
                if (value != null && value.isString()) {
                    return value.asString();
                }
            }
            return null;
        }
    }
}
