package services.applicationapi.calendar.configurations;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app.calendar.mail")
public record CalendarMailProperties(String apiKey, String apiSecretKey, String fromEmail,
        String fromName, URI baseUrl, Duration timeout, Duration pollInterval, int batchSize) {

    public CalendarMailProperties {
        if (baseUrl == null || !"https".equalsIgnoreCase(baseUrl.getScheme())
                || timeout == null || timeout.isZero() || timeout.isNegative()
                || pollInterval == null || pollInterval.compareTo(Duration.ofSeconds(10)) < 0
                || batchSize < 1 || batchSize > 100
                || fromName == null || fromName.isBlank()) {
            throw new IllegalArgumentException("Calendar mail settings are invalid");
        }
    }

    public boolean configured() {
        return apiKey != null && !apiKey.isBlank()
                && apiSecretKey != null && !apiSecretKey.isBlank()
                && fromEmail != null && fromEmail.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    }
}
