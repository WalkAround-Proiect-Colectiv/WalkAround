package services.applicationapi.events.recommendation;

import java.util.UUID;

/**
 * Records user event interactions ({@code SAVED}, {@code UNSAVED}, {@code VIEWED})
 * for event recommendation scoring and AI context tools.
 */
public interface EventInteractionRecorder {

    void recordSaved(UUID userId, String eventKey, String localityKey, String title, String description, String venueName);

    void recordUnsaved(UUID userId, String eventKey, String localityKey, String title, String description, String venueName);

    void recordViewed(UUID userId, String eventKey, String localityKey, String title, String description, String venueName);
}
