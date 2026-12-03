package services.applicationapi.events.configurations;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("app.events.calendar")
public record EventCalendarProperties(@DefaultValue("PT1H") Duration defaultTimedDuration) {

    public EventCalendarProperties {
        if (defaultTimedDuration == null || defaultTimedDuration.isZero()
                || defaultTimedDuration.isNegative()
                || defaultTimedDuration.compareTo(Duration.ofDays(1)) > 0) {
            throw new IllegalArgumentException("The default calendar duration for events must be between 1 second and 1 day");
        }
    }
}
