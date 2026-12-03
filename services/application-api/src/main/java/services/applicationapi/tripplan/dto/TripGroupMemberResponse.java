package services.applicationapi.tripplan.dto;

import java.time.Instant;
import java.util.UUID;
import services.applicationapi.tripplan.model.GroupRole;

public record TripGroupMemberResponse(
        UUID userId,
        String displayName,
        GroupRole role,
        Instant joinedAt
) {
}