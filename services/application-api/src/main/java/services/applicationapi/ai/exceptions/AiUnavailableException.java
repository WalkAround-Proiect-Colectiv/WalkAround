package services.applicationapi.ai.exceptions;

/**
 * Internal exception raised when the local AI runtime is unavailable, timed out,
 * or exceeded tool-calling limits. Caught by {@code RecommendationEngineImpl} to trigger fallback.
 */
public class AiUnavailableException extends RuntimeException {

    public AiUnavailableException(String message) {
        super(message);
    }

    public AiUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
