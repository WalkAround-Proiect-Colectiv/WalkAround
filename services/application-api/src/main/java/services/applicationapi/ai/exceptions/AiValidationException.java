package services.applicationapi.ai.exceptions;

/**
 * Internal exception raised when structured AI output is missing or fails task validation.
 * Caught by {@code RecommendationEngineImpl} to trigger deterministic fallback.
 */
public class AiValidationException extends RuntimeException {

    public AiValidationException(String message) {
        super(message);
    }

    public AiValidationException(String message, Throwable cause) {
        super(message, cause);
    }
}
