package services.applicationapi.tripplan.dto;

import java.time.Instant;
import java.util.UUID;

/** A waiting invitation, as the group's admins see it. */
public record DirectInviteSummary(UUID id, String username, String displayName, Instant createdAt,
                                  Instant expiresAt) {
}
