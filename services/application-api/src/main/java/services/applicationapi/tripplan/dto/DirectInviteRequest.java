package services.applicationapi.tripplan.dto;

import jakarta.validation.constraints.NotNull;

/** The username to invite; checked by the service so the error can explain it. */
public record DirectInviteRequest(@NotNull String username) {
}
