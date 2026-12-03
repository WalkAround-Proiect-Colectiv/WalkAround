package services.applicationapi.tripplan.dto;

/** A suggested user; {@code invited} is true when an invitation is already waiting. */
public record InviteCandidate(String username, String displayName, boolean invited) {
}
