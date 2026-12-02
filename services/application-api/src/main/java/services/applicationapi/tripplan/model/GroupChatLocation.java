package services.applicationapi.tripplan.model;

import java.util.UUID;

public record GroupChatLocation(
        UUID messageId,
        double latitude,
        double longitude,
        String title,
        String description) {
}