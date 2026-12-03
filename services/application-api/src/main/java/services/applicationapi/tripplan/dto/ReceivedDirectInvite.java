package services.applicationapi.tripplan.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * An invitation as its invited user sees it.
 *
 * @param status PENDING, ACCEPTED, DECLINED, CANCELLED or EXPIRED
 */
public record ReceivedDirectInvite(UUID id, UUID groupId, String groupName, String invitedByName,
                                   Instant createdAt, Instant expiresAt, String status) {
}
