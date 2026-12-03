package services.routingservice.transit.configuration;

import java.net.URI;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Set;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * @param userAgent     identifies the app to Transitous: name, version and a contact (its usage policy requires it)
 * @param cacheTtl      how long an identical search is answered from memory
 * @param dailyLimit    most searches sent per UTC day; Transitous asks to be contacted above 720
 * @param extraHolidays additional dates with a special timetable
 */
@ConfigurationProperties("app.transit")
public record TransitProperties(
        @DefaultValue("https://api.transitous.org") URI baseUrl,
        @DefaultValue("WalkAround/1.0 (https://github.com/WalkAround-Proiect-Colectiv/WalkAround)") String userAgent,
        @DefaultValue("PT8S") Duration timeout,
        @DefaultValue("PT1M") Duration cacheTtl,
        @DefaultValue("700") int dailyLimit,
        @DefaultValue Set<LocalDate> extraHolidays
) {
    public TransitProperties {
        if (!"https".equalsIgnoreCase(baseUrl.getScheme()) || userAgent.isBlank()
                || timeout.isNegative() || timeout.isZero() || timeout.compareTo(Duration.ofSeconds(12)) > 0
                || cacheTtl.isNegative() || cacheTtl.compareTo(Duration.ofMinutes(5)) > 0
                || dailyLimit < 1) {
            throw new IllegalArgumentException("Public transport settings are invalid");
        }
    }
}
