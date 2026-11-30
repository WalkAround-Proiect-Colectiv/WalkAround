package services.applicationapi.tripplan.dto;

public record GroupChatLocationResponse(
        double latitude,
        double longitude,
        String title,
        String description
) {}
