package services.applicationapi.tripplan.dto;

import jakarta.validation.constraints.Size;

public record GroupChatLocationRequest(
        double latitude,
        double longitude,
        @Size(max = 200) String title,
        @Size(max = 500) String description
) {}