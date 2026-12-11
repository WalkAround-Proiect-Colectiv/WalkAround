package services.applicationapi.journal.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.journal.cover-image")
public record JournalCoverImageProperties(
        long maxBytes,
        long maxPixels,
        int outputSize,
        int thumbnailSize
) {
    public JournalCoverImageProperties {
        if (maxBytes <= 0) maxBytes = 5_242_880L;
        if (maxPixels <= 0) maxPixels = 25_000_000L;
        if (outputSize <= 0) outputSize = 1600;
        if (thumbnailSize <= 0) thumbnailSize = 640;
    }
}
