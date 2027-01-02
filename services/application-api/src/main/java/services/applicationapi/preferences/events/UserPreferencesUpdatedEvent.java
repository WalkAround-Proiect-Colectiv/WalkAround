package services.applicationapi.preferences.events;

import java.util.UUID;

public record UserPreferencesUpdatedEvent(UUID userId) {
}
