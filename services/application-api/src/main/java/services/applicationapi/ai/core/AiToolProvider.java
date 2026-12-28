package services.applicationapi.ai.core;

import java.util.UUID;
import org.springframework.ai.chat.model.ToolContext;

/**
 * Marker interface for read-only {@code @Tool} provider beans used by {@link RecommendationTask}.
 * <p>
 * Implementations must never accept {@code userId} as a tool parameter; they must read the
 * authenticated owner ID strictly via {@link #requireUserId(ToolContext)}.
 */
public interface AiToolProvider {

    String USER_ID_CONTEXT_KEY = "userId";

    static UUID requireUserId(ToolContext toolContext) {
        if (toolContext == null || toolContext.getContext() == null) {
            throw new IllegalStateException("Authenticated userId is missing from ToolContext");
        }
        Object raw = toolContext.getContext().get(USER_ID_CONTEXT_KEY);
        if (raw instanceof UUID uuid) {
            return uuid;
        }
        if (raw instanceof String str && !str.isBlank()) {
            try {
                return UUID.fromString(str);
            } catch (IllegalArgumentException ex) {
                throw new IllegalStateException("Invalid userId in ToolContext", ex);
            }
        }
        throw new IllegalStateException("Authenticated userId is missing from ToolContext");
    }
}
