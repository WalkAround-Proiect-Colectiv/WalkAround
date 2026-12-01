package services.applicationapi.calendar.configurations;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app.calendar.reminders")
public record CalendarReminderProperties(List<Duration> offsets, Duration pollInterval, int batchSize) {

    public CalendarReminderProperties {
        if (offsets == null || offsets.isEmpty() || offsets.size() > 5
                || offsets.stream().anyMatch(offset -> offset == null || offset.isZero() || offset.isNegative()
                        || offset.compareTo(Duration.ofDays(30)) > 0
                        || offset.getNano() != 0)
                || offsets.stream().distinct().count() != offsets.size()
                || pollInterval == null || pollInterval.compareTo(Duration.ofSeconds(10)) < 0
                || batchSize < 1 || batchSize > 200) {
            throw new IllegalArgumentException("Calendar reminder settings are outside their allowed ranges");
        }
        offsets = List.copyOf(offsets);
    }
}
