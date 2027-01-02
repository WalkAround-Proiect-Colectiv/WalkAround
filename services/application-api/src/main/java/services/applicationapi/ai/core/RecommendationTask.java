package services.applicationapi.ai.core;

import java.util.List;

/**
 * Typed contract for a recommendation task executed by {@link RecommendationEngine}.
 *
 * @param <C> feature-specific context passed into prompts, validation, and rule fallback
 * @param <R> structured result type returned by the LLM and fallback
 */
public interface RecommendationTask<C, R> {

    String name();

    String systemPrompt();

    String userPrompt(C context);

    List<AiToolProvider> tools();

    Class<R> resultType();

    R validate(R rawResult, C context);

    R fallback(C context);
}
