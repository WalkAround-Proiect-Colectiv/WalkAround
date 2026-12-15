package services.applicationapi.journal.configuration;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.journal.day-media")
public record JournalDayMediaProperties(
        long videoMaxBytes,
        int videoMaxDurationSeconds,
        int maxItems,
        Duration uploadTimeout
) {
    public JournalDayMediaProperties {
        if (videoMaxBytes <= 0) videoMaxBytes = 20_971_520L;
        if (videoMaxDurationSeconds <= 0) videoMaxDurationSeconds = 180;
        if (maxItems <= 0) maxItems = 20;
        if (uploadTimeout == null || uploadTimeout.isNegative() || uploadTimeout.isZero()) {
            uploadTimeout = Duration.ofSeconds(60);
        }
    }
}
