package services.applicationapi.ai.config;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Configuration properties for the local-AI recommendation engine.
 *
 * @param enabled         whether AI inference is enabled (falls back to deterministic rules when false)
 * @param baseUrl         base URL of the local Ollama server
 * @param model           Ollama model name used for recommendations
 * @param temperature     sampling temperature for the Ollama chat model (0.0 to 2.0)
 * @param timeout         per-call HTTP and execution timeout
 * @param maxConcurrency  maximum number of concurrent AI inference calls
 * @param maxToolRounds   maximum number of tool-calling rounds per recommendation request
 * @param cacheTtl        time-to-live for cached AI recommendation outcomes
 * @param cacheMaxEntries maximum number of cached recommendation outcomes held in memory
 * @param maxCandidates   maximum number of pre-scored candidates passed to the AI task
 */
@ConfigurationProperties("app.ai")
public record AiProperties(
        @DefaultValue("false") boolean enabled,
        @DefaultValue("http://localhost:11434") URI baseUrl,
        @DefaultValue("qwen2.5:3b") String model,
        @DefaultValue("0.0") double temperature,
        @DefaultValue("PT20S") Duration timeout,
        @DefaultValue("2") int maxConcurrency,
        @DefaultValue("4") int maxToolRounds,
        @DefaultValue("PT1H") Duration cacheTtl,
        @DefaultValue("1000") int cacheMaxEntries,
        @DefaultValue("20") int maxCandidates
) {

    public AiProperties {
        String scheme = baseUrl == null ? null : baseUrl.getScheme();
        if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
            throw new IllegalArgumentException("app.ai.base-url must use HTTP or HTTPS");
        }
        if (model == null || model.isBlank()) {
            throw new IllegalArgumentException("app.ai.model must not be blank");
        }
        if (Double.isNaN(temperature) || Double.isInfinite(temperature) || temperature < 0.0 || temperature > 2.0) {
            throw new IllegalArgumentException("app.ai.temperature must be between 0.0 and 2.0");
        }
        if (timeout == null || timeout.isNegative() || timeout.isZero()) {
            throw new IllegalArgumentException("app.ai.timeout must be positive");
        }
        if (maxConcurrency < 1) {
            throw new IllegalArgumentException("app.ai.max-concurrency must be at least 1");
        }
        if (maxToolRounds < 1) {
            throw new IllegalArgumentException("app.ai.max-tool-rounds must be at least 1");
        }
        if (cacheTtl == null || cacheTtl.isNegative() || cacheTtl.isZero()) {
            throw new IllegalArgumentException("app.ai.cache-ttl must be positive");
        }
        if (cacheMaxEntries < 1) {
            throw new IllegalArgumentException("app.ai.cache-max-entries must be at least 1");
        }
        if (maxCandidates < 1 || maxCandidates > 50) {
            throw new IllegalArgumentException("app.ai.max-candidates must be between 1 and 50");
        }
    }
}
