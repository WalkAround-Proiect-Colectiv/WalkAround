package services.applicationapi.tripplan.configurations;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("app.group-chat.voice")
public record GroupChatVoiceProperties(
        @DefaultValue("2097152") long maxBytes,
        @DefaultValue("60") int maxDurationSeconds,
        @DefaultValue("PT5M") Duration signedUrlTtl
) {
    public GroupChatVoiceProperties {
        if (signedUrlTtl == null || signedUrlTtl.isNegative() || signedUrlTtl.isZero()
                || signedUrlTtl.compareTo(Duration.ofHours(1)) > 0) {
            throw new IllegalArgumentException("Voice URL lifetime must be positive and at most one hour");
        }
        if (maxBytes < 1 || maxBytes > 2097152) {
            throw new IllegalArgumentException("Voice limit must be between 1 byte and 2 MiB");
        }
        if (maxDurationSeconds < 1 || maxDurationSeconds > 60) {
            throw new IllegalArgumentException("Voice duration limit must be between 1 and 60 seconds");
        }
    }
}
