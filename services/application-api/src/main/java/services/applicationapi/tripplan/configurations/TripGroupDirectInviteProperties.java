package services.applicationapi.tripplan.configurations;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Limits for invitations sent by username.
 *
 * @param ttl            how long an invitation waits for an answer
 * @param maxWaiting     waiting invitations allowed per group
 * @param maxSuggestions usernames suggested while an admin types
 */
@ConfigurationProperties("app.trip-group-direct-invites")
public record TripGroupDirectInviteProperties(
        @DefaultValue("P7D") Duration ttl,
        @DefaultValue("20") int maxWaiting,
        @DefaultValue("8") int maxSuggestions
) {
    public TripGroupDirectInviteProperties {
        if (ttl.isZero() || ttl.isNegative() || ttl.compareTo(Duration.ofDays(30)) > 0
                || maxWaiting < 1 || maxWaiting > 100 || maxSuggestions < 1 || maxSuggestions > 20) {
            throw new IllegalArgumentException("Direct group invitation limits are outside their allowed ranges");
        }
    }
}
