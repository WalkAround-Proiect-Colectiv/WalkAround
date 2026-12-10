package services.applicationapi.journal.configuration;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.journal.cover-image.imagekit")
public record JournalImageKitProperties(
        String privateKey,
        String urlEndpoint,
        String uploadUrl,
        String filesUrl,
        Duration timeout,
        Duration signedUrlTtl
) {
    public JournalImageKitProperties {
        privateKey = privateKey == null ? "" : privateKey.strip();
        urlEndpoint = urlEndpoint == null ? "" : urlEndpoint.strip();
        uploadUrl = (uploadUrl == null || uploadUrl.isBlank())
                ? "https://upload.imagekit.io/api/v1/files/upload" : uploadUrl.strip();
        filesUrl = (filesUrl == null || filesUrl.isBlank())
                ? "https://api.imagekit.io/v1/files" : filesUrl.strip();
        if (timeout == null || timeout.isNegative() || timeout.isZero()) timeout = Duration.ofSeconds(10);
        if (signedUrlTtl == null || signedUrlTtl.isNegative() || signedUrlTtl.isZero()) signedUrlTtl = Duration.ofHours(1);
    }
}